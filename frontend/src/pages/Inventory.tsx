// ============================================================
// Inventory Management — Medicine CRUD & Catalog
// ============================================================
// Full inventory management interface with:
//   - Status-based tab filtering (Active, Low Stock, Expiring, Expired, Out of Stock)
//   - Search across name, generic, category, batch, barcode
//   - Add/Edit/Delete medicines (admin only)
//   - CSV import of master medicine catalog
//   - Master medicine autocomplete (Elasticsearch-powered)
//   - Barcode scanning for barcode field
//   - Medicine detail modal (read-only view)
//   - Responsive desktop table + mobile card layout
//
// Form validation enforces required fields, non-negative numbers,
// and date ordering (expiry > purchase, expiry > today).
// ============================================================

import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../components/AuthContext';
import { useLocation } from 'react-router-dom';
import { API_BASE, api, getToken } from '../lib/apiClient';
import { MasterMedicine, Medicine } from '../types';
import {
  Plus, Search, Edit2, Trash2, AlertCircle, Download, Package,
  Scan, X, Barcode, Loader2, ArrowUpRight, AlertTriangle, Upload, Eye
} from 'lucide-react';
import { formatCurrency, cn } from '../lib/utils';
import { format, isBefore, addDays } from 'date-fns';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { motion, AnimatePresence } from 'motion/react';
import LoadingScreen from '../components/LoadingScreen';
import { useToast } from '../components/ToastContext';

type InventoryTab = 'active' | 'lowStock' | 'expiring' | 'expired' | 'outOfStock';

interface MedicineFormData {
  masterMedicineId: string;
  name: string;
  genericName: string;
  brandManufacturer: string;
  category: string;
  strength: string;
  dosageForm: string;
  batchLotNumber: string;
  barcode: string;
  supplier: string;
  purchaseDate: string;
  purchasePrice: string;
  sellingPrice: string;
  quantity: string;
  unitPackSize: string;
  expiryDate: string;
  reorderLevel: string;
  storageLocation: string;
  notes: string;
}

const emptyForm: MedicineFormData = {
  masterMedicineId: '',
  name: '',
  genericName: '',
  brandManufacturer: '',
  category: '',
  strength: '',
  dosageForm: '',
  batchLotNumber: '',
  barcode: '',
  supplier: '',
  purchaseDate: '',
  purchasePrice: '',
  sellingPrice: '',
  quantity: '',
  unitPackSize: '',
  expiryDate: '',
  reorderLevel: '',
  storageLocation: '',
  notes: '',
};

const categoryOptions = [
  'Analgesic',
  'Antibiotic',
  'Antihistamine',
  'Antacid',
  'Antiseptic',
  'Cardiovascular',
  'Dermatology',
  'Diabetes Care',
  'Respiratory',
  'Vitamin & Supplement',
];

const dosageFormOptions = ['Tablet', 'Capsule', 'Syrup', 'Injection', 'Cream', 'Ointment', 'Drops', 'Inhaler', 'Gel', 'Suspension', 'Powder', 'Solution'];

/** Returns today's date in YYYY-MM-DD format for input[type=date] */
const today = () => new Date().toISOString().slice(0, 10);

/** Converts a Medicine object to form data shape (all values as strings for controlled inputs) */
const medicineToForm = (medicine: Medicine): MedicineFormData => ({
  masterMedicineId: medicine.masterMedicineId || '',
  name: medicine.name || '',
  genericName: medicine.genericName || '',
  brandManufacturer: medicine.brandManufacturer || '',
  category: medicine.category || '',
  strength: medicine.strength || '',
  dosageForm: medicine.dosageForm || '',
  batchLotNumber: medicine.batchLotNumber || '',
  barcode: medicine.barcode || '',
  supplier: medicine.supplier || '',
  purchaseDate: medicine.purchaseDate || today(),
  purchasePrice: String(medicine.purchasePrice ?? ''),
  sellingPrice: String(medicine.sellingPrice ?? ''),
  quantity: String(medicine.quantity ?? ''),
  unitPackSize: medicine.unitPackSize || '',
  expiryDate: medicine.expiryDate || '',
  reorderLevel: String(medicine.reorderLevel ?? 0),
  storageLocation: medicine.storageLocation || '',
  notes: medicine.notes || '',
});

const Inventory: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const location = useLocation();
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingMed, setEditingMed] = useState<Medicine | null>(null);
  const [pageLoading, setPageLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [activeTab, setActiveTab] = useState<InventoryTab>('active');
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [formData, setFormData] = useState<MedicineFormData>(emptyForm);
  const [formErrors, setFormErrors] = useState<Partial<Record<keyof MedicineFormData, string>>>({});
  const [masterResults, setMasterResults] = useState<MasterMedicine[]>([]);
  const [masterSearchLoading, setMasterSearchLoading] = useState(false);
  const [isAutocompleteOpen, setIsAutocompleteOpen] = useState(false);
  const [csvImporting, setCsvImporting] = useState(false);
  const [viewingMed, setViewingMed] = useState<Medicine | null>(null);

  useEffect(() => {
    if (location.state?.tab) setActiveTab(location.state.tab);
  }, [location.state]);

  const isAdmin = user?.role === 'admin';

  const supplierOptions = useMemo(
    () => Array.from(new Set(medicines.map((medicine) => medicine.supplier).filter(Boolean) as string[])).sort(),
    [medicines]
  );

/** Fetches all medicines for the current shop from the API */
  const fetchMedicines = async () => {
    try {
      const data = await api.get<Medicine[]>('/medicines');
      setMedicines(data);
    } catch {
      showToast({ type: 'error', title: 'Inventory could not load', message: 'Please refresh the page or try again shortly.' });
    } finally {
      setPageLoading(false);
    }
  };

  // Load medicines on mount
  useEffect(() => { fetchMedicines(); }, []);

  useEffect(() => {
    let scanner: Html5QrcodeScanner | null = null;
    if (isScannerOpen) {
      scanner = new Html5QrcodeScanner('reader', { fps: 10, qrbox: { width: 250, height: 250 } }, false);
      scanner.render(
        (decodedText) => {
          setFormData((prev) => ({ ...prev, barcode: decodedText }));
          setIsScannerOpen(false);
          showToast({ type: 'success', title: 'Barcode captured', message: decodedText });
          if (scanner) scanner.clear();
        },
        () => {}
      );
    }
    return () => { if (scanner) scanner.clear().catch(err => console.error('Failed to clear scanner', err)); };
  }, [isScannerOpen]);

  const updateField = (field: keyof MedicineFormData, value: string) => {
    setFormData((current) => ({ ...current, [field]: value }));
    setFormErrors((current) => ({ ...current, [field]: undefined }));
  };

  const updateMedicineName = (value: string) => {
    setFormData((current) => ({ ...current, name: value, masterMedicineId: '' }));
    setFormErrors((current) => ({ ...current, name: undefined }));
    setIsAutocompleteOpen(value.trim().length >= 2);
  };

/**
   * Master medicine autocomplete — debounced search (350ms).
   * Queries Elasticsearch (or SQL fallback) when user types 2+ characters.
   * Skips search if a master medicine is already selected.
   */
  useEffect(() => {
    const term = formData.name.trim();
    if (!isModalOpen || formData.masterMedicineId || term.length < 2) {
      setMasterResults([]);
      setMasterSearchLoading(false);
      return;
    }

    const timeout = window.setTimeout(async () => {
      setMasterSearchLoading(true);
      try {
        const response = await api.post<{ results: MasterMedicine[] }>('/medicines/search', { query: term, limit: 10 });
        setMasterResults(response.results || []);
        setIsAutocompleteOpen(true);
      } catch {
        setMasterResults([]);
      } finally {
        setMasterSearchLoading(false);
      }
    }, 350); // Debounce to avoid excessive API calls

    return () => window.clearTimeout(timeout);
  }, [formData.masterMedicineId, formData.name, isModalOpen]);

/**
   * Auto-fills form fields from a selected master medicine catalog entry.
   * Clears related validation errors.
   */
  const selectMasterMedicine = (medicine: MasterMedicine) => {
    setFormData((current) => ({
      ...current,
      masterMedicineId: medicine.id,
      name: medicine.brand_name,
      genericName: medicine.generic_name || '',
      brandManufacturer: medicine.manufacturer || '',
      category: medicine.type || '',
      dosageForm: medicine.dosage_form || '',
      strength: medicine.strength || '',
      supplier: medicine.manufacturer || current.supplier,
    }));
    setFormErrors((current) => ({
      ...current,
      name: undefined,
      genericName: undefined,
      brandManufacturer: undefined,
      category: undefined,
      dosageForm: undefined,
      strength: undefined,
      supplier: undefined,
    }));
    setIsAutocompleteOpen(false);
    setMasterResults([]);
  };

  const openCreateModal = () => {
    setEditingMed(null);
    setFormData({ ...emptyForm, purchaseDate: today() });
    setFormErrors({});
    setIsModalOpen(true);
  };

  const openEditModal = (medicine: Medicine) => {
    setEditingMed(medicine);
    setFormData(medicineToForm(medicine));
    setFormErrors({});
    setIsModalOpen(true);
  };

  const hasUnsavedChanges = () => JSON.stringify(formData) !== JSON.stringify(editingMed ? medicineToForm(editingMed) : { ...emptyForm, purchaseDate: today() });

  const requestCloseModal = () => {
    if (hasUnsavedChanges() && !window.confirm('You have unsaved medicine details. Discard them and close this form?')) return;
    setIsModalOpen(false);
    setEditingMed(null);
    setFormErrors({});
  };

/**
   * Validates all medicine form fields.
   * Checks: required fields, non-negative numbers, date ordering.
   * Returns true if valid, false otherwise (errors shown inline).
   */
  const validateForm = () => {
    const errors: Partial<Record<keyof MedicineFormData, string>> = {};
    const required: Array<[keyof MedicineFormData, string]> = [
      ['name', 'Medicine name is required.'],
      ['category', 'Category is required.'],
      ['strength', 'Strength is required.'],
      ['dosageForm', 'Dosage form is required.'],
      // ['batchLotNumber', 'Batch / lot number is required.'],
      ['supplier', 'Supplier is required.'],
      ['purchaseDate', 'Purchase date is required.'],
      ['purchasePrice', 'Purchase price is required.'],
      ['sellingPrice', 'Selling price is required.'],
      ['quantity', 'Quantity is required.'],
      ['unitPackSize', 'Unit / pack size is required.'],
      ['expiryDate', 'Expiry date is required.'],
      // ['reorderLevel', 'Reorder level is required.'],
    ];

    required.forEach(([field, message]) => {
      if (!String(formData[field]).trim()) errors[field] = message;
    });

    const quantity = Number(formData.quantity);
    const purchasePrice = Number(formData.purchasePrice);
    const sellingPrice = Number(formData.sellingPrice);
    const reorderLevel = Number(formData.reorderLevel);

    if (formData.quantity && (!Number.isFinite(quantity) || quantity < 0)) errors.quantity = 'Quantity cannot be negative.';
    if (formData.purchasePrice && (!Number.isFinite(purchasePrice) || purchasePrice < 0)) errors.purchasePrice = 'Purchase price cannot be negative.';
    if (formData.sellingPrice && (!Number.isFinite(sellingPrice) || sellingPrice < 0)) errors.sellingPrice = 'Selling price cannot be negative.';
    if (formData.reorderLevel && (!Number.isFinite(reorderLevel) || reorderLevel < 0)) errors.reorderLevel = 'Reorder level cannot be negative.';
    if (formData.expiryDate && formData.expiryDate < today()) errors.expiryDate = 'Expiry date cannot be in the past.';
    if (formData.expiryDate && formData.purchaseDate && formData.expiryDate < formData.purchaseDate) errors.expiryDate = 'Expiry date cannot be earlier than purchase date.';

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const submitPayload = () => ({
    ...formData,
    quantity: Number(formData.quantity),
    purchasePrice: Number(formData.purchasePrice),
    sellingPrice: Number(formData.sellingPrice),
    reorderLevel: Number(formData.reorderLevel),
  });

/**
   * Form submission handler — creates or updates a medicine.
   * Converts string form values to numbers for the API.
   * Shows warning if selling price < purchase price.
   */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !validateForm()) return;

    if (Number(formData.sellingPrice) < Number(formData.purchasePrice)) {
      showToast({ type: 'info', title: 'Selling below cost', message: 'Selling price is lower than purchase price. Review margins before continuing.' });
    }

    setSubmitting(true);
    try {
      if (editingMed) {
        if (!isAdmin) {
          showToast({ type: 'error', title: 'Admin access required', message: 'Only admins can update medicine information.' });
          return;
        }
        await api.put(`/medicines/${editingMed.id}`, submitPayload());
        showToast({ type: 'success', title: 'Medicine updated', message: `${formData.name} was updated successfully.` });
      } else {
        await api.post('/medicines', submitPayload());
        showToast({ type: 'success', title: 'Medicine added', message: `${formData.name} is now available in inventory.` });
      }
      await fetchMedicines();
      setIsModalOpen(false);
      setEditingMed(null);
      setFormData({ ...emptyForm, purchaseDate: today() });
    } catch (error: any) {
      showToast({ type: 'error', title: 'Could not save medicine', message: error.message || 'Please check the medicine details and try again.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!isAdmin) {
      showToast({ type: 'error', title: 'Admin access required', message: 'Only admins can delete medicines.' });
      return;
    }
    if (window.confirm('Are you sure you want to delete this medicine?')) {
      try {
        await api.del(`/medicines/${id}`);
        setMedicines(prev => prev.filter(m => m.id !== id));
        showToast({ type: 'success', title: 'Medicine deleted', message: 'The item was removed from inventory.' });
      } catch (error: any) {
        showToast({ type: 'error', title: 'Could not delete medicine', message: error.message || 'Please try again.' });
      }
    }
  };

/**
   * CSV import handler — sends raw CSV to the backend.
   * Uses fetch() directly (not api.post) because the body is text/csv, not JSON.
   * Shows results: imported, updated, skipped counts.
   */
  const handleCsvImport = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.csv')) {
      showToast({ type: 'error', title: 'Invalid file', message: 'Please choose a CSV file.' });
      return;
    }

    setCsvImporting(true);
    try {
      const token = getToken();
      const response = await fetch(`${API_BASE}/medicines/master/import`, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/csv',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: await file.text(),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'CSV import failed.');
      showToast({
        type: 'success',
        title: 'Medicine catalog imported',
        message: `${data.imported} added, ${data.updated} updated, ${data.skipped} skipped. Search uses ${data.searchBackend}.`,
      });
    } catch (error: any) {
      showToast({ type: 'error', title: 'CSV import failed', message: error.message || 'Please check the CSV format and try again.' });
    } finally {
      setCsvImporting(false);
    }
  };

/**
   * Filters medicines by active tab and search term.
   * Search matches against: name, generic, category, manufacturer, batch, barcode.
   */
  const filteredMedicines = medicines.filter(m => {
    const status = m.status || 'in_stock';
    if (activeTab === 'outOfStock' && status !== 'out_of_stock') return false;
    if (activeTab === 'lowStock' && status !== 'low_stock') return false;
    if (activeTab === 'expiring' && status !== 'expiring_soon') return false;
    if (activeTab === 'expired' && status !== 'expired') return false;
    if (activeTab === 'active' && !['in_stock', 'low_stock', 'expiring_soon'].includes(status)) return false;
    return m.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
           m.genericName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
           m.category?.toLowerCase().includes(searchTerm.toLowerCase()) ||
           m.brandManufacturer?.toLowerCase().includes(searchTerm.toLowerCase()) ||
           m.batchLotNumber?.toLowerCase().includes(searchTerm.toLowerCase()) ||
           m.barcode?.includes(searchTerm);
  });

  const renderField = (
    field: keyof MedicineFormData,
    label: string,
    options: {
      required?: boolean;
      type?: string;
      placeholder?: string;
      list?: string;
      min?: string;
      step?: string;
      textarea?: boolean;
    } = {}
  ) => (
    <div className="space-y-1.5">
      <label htmlFor={`medicine-${field}`} className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">
        {label}{options.required ? ' *' : ''}
      </label>
      {options.textarea ? (
        <textarea
          id={`medicine-${field}`}
          value={formData[field]}
          onChange={(e) => updateField(field, e.target.value)}
          className={cn('w-full px-4 py-3 bg-gray-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 outline-none text-gray-900 font-medium resize-none min-h-28', formErrors[field] && 'border-rose-300 bg-rose-50/50')}
          placeholder={options.placeholder}
          aria-invalid={Boolean(formErrors[field])}
          aria-describedby={formErrors[field] ? `medicine-${field}-error` : undefined}
        />
      ) : (
        <input
          id={`medicine-${field}`}
          type={options.type || 'text'}
          list={options.list}
          min={options.min}
          step={options.step}
          value={formData[field]}
          onChange={(e) => updateField(field, e.target.value)}
          className={cn('w-full px-4 py-3 bg-gray-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 outline-none text-gray-900 font-medium placeholder:text-gray-300', formErrors[field] && 'border-rose-300 bg-rose-50/50')}
          placeholder={options.placeholder}
          aria-invalid={Boolean(formErrors[field])}
          aria-describedby={formErrors[field] ? `medicine-${field}-error` : undefined}
        />
      )}
      {formErrors[field] && <p id={`medicine-${field}-error`} className="text-xs font-bold text-rose-600 ml-1">{formErrors[field]}</p>}
    </div>
  );

  if (pageLoading) {
    return <LoadingScreen compact title="Loading inventory" message="Fetching medicines, stock levels, and expiry status..." />;
  }

  return (
    <div className="space-y-8 pb-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Inventory Management</h1>
          <p className="text-gray-500 font-medium">Manage your medicines, stock levels, and expiry dates</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {isAdmin && (
            <label className={cn('flex items-center gap-2 px-5 py-2.5 bg-white border border-gray-200 rounded-2xl text-sm font-bold text-gray-600 hover:bg-gray-50 transition-all shadow-sm active:scale-[0.98] cursor-pointer', csvImporting && 'opacity-60 pointer-events-none')}>
              {csvImporting ? <Loader2 size={18} className="text-blue-500 animate-spin" /> : <Upload size={18} className="text-blue-500" />}
              Import CSV
              <input type="file" accept=".csv,text/csv" className="hidden" onChange={handleCsvImport} disabled={csvImporting} />
            </label>
          )}
          <button className="flex items-center gap-2 px-5 py-2.5 bg-white border border-gray-200 rounded-2xl text-sm font-bold text-gray-600 hover:bg-gray-50 transition-all shadow-sm active:scale-[0.98]"><Download size={18} className="text-blue-500" /> Export CSV</button>
          <button onClick={openCreateModal} className="flex items-center gap-2 px-6 py-2.5 bg-blue-600 text-white rounded-2xl text-sm font-bold hover:bg-blue-700 transition-all shadow-lg shadow-blue-200 active:scale-[0.98]"><Plus size={18} /> Add New Medicine</button>
        </div>
      </div>

      <div className="bg-white p-4 rounded-3xl border border-gray-100 shadow-sm shadow-gray-200/50 flex flex-col md:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
          <input type="text" placeholder="Search by name, generic, or barcode..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="w-full pl-12 pr-4 py-3 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-600 outline-none transition-all text-gray-900 placeholder-gray-400 font-medium" />
        </div>
        <div className="flex items-center gap-2 p-1 bg-gray-50 rounded-2xl overflow-x-auto">
          {(['active', 'lowStock', 'expiring', 'expired', 'outOfStock'] as const).map(tab => (
            <button key={tab} onClick={() => setActiveTab(tab)} className={cn('px-6 py-2 text-xs font-bold uppercase tracking-widest rounded-xl transition-all whitespace-nowrap', activeTab === tab ? (tab === 'expired' || tab === 'outOfStock' ? 'bg-white text-red-600 shadow-sm' : tab === 'expiring' || tab === 'lowStock' ? 'bg-white text-orange-600 shadow-sm' : 'bg-white text-blue-600 shadow-sm') : 'text-gray-400 hover:text-gray-600')}>{tab === 'outOfStock' ? 'Out of Stock' : tab === 'lowStock' ? 'Low Stock' : tab.charAt(0).toUpperCase() + tab.slice(1)}</button>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-[2.5rem] border border-gray-100 shadow-sm shadow-gray-200/50 overflow-hidden">
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-gray-50/50 text-[10px] font-bold text-gray-400 uppercase tracking-[0.2em]">
                <th className="px-8 py-5">Medicine Details</th>
                <th className="px-8 py-5">Stock Level</th>
                <th className="px-8 py-5">Pricing</th>
                <th className="px-8 py-5">Expiry Date</th>
                <th className="px-8 py-5">Status</th>
                <th className="px-8 py-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              <AnimatePresence mode="popLayout">
                {filteredMedicines.map((med) => {
                  const isLow = med.status === 'low_stock';
                  const isExpired = med.status === 'expired';
                  const isExpiringSoon = med.status === 'expiring_soon';
                  const isOut = med.status === 'out_of_stock';
                  return (
                    <motion.tr layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} key={med.id} className="hover:bg-gray-50/50 transition-colors group">
                      <td className="px-8 py-6"><div className="flex items-center gap-4"><div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center text-blue-600 border border-blue-100 group-hover:bg-white transition-colors"><Package size={24} /></div><div><p className="text-sm font-black text-gray-900 tracking-tight group-hover:text-blue-600 transition-colors">{med.name}</p><p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">{med.strength ? `${med.strength} • ` : ''}{med.genericName || 'No generic name'}</p></div></div></td>
                      <td className="px-8 py-6"><div className="flex flex-col"><span className={cn('text-sm font-black tracking-tight', isLow ? 'text-orange-600' : 'text-gray-900')}>{med.quantity} {med.unitPackSize || 'Units'}</span><span className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">{med.category}</span></div></td>
                      <td className="px-8 py-6"><div className="flex flex-col"><span className="text-sm font-black text-gray-900 tracking-tight">{formatCurrency(med.sellingPrice)}</span><span className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">Cost: {formatCurrency(med.purchasePrice)}</span></div></td>
                      <td className="px-8 py-6"><div className="flex flex-col"><span className={cn('text-sm font-bold', isExpired ? 'text-red-600' : isExpiringSoon ? 'text-orange-600' : 'text-gray-700')}>{format(new Date(med.expiryDate), 'MMM dd, yyyy')}</span><span className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">Batch: {med.batchLotNumber || 'N/A'}</span></div></td>
                      <td className="px-8 py-6">
                        {isExpired ? <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-bold bg-red-50 text-red-600 rounded-xl uppercase tracking-wider border border-red-100"><AlertCircle size={12} /> Expired</span>
                        : isOut ? <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-bold bg-red-50 text-red-600 rounded-xl uppercase tracking-wider border border-red-100"><AlertCircle size={12} /> Out of Stock</span>
                        : isExpiringSoon ? <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-bold bg-orange-50 text-orange-600 rounded-xl uppercase tracking-wider border border-orange-100"><AlertCircle size={12} /> Expiring</span>
                        : isLow ? <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-bold bg-orange-50 text-orange-600 rounded-xl uppercase tracking-wider border border-orange-100"><AlertCircle size={12} /> Low Stock</span>
                        : <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-bold bg-green-50 text-green-600 rounded-xl uppercase tracking-wider border border-green-100"><div className="w-1.5 h-1.5 bg-green-600 rounded-full animate-pulse" /> In Stock</span>}
                      </td>
                      <td className="px-8 py-6 text-right">                        <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-all">
                          <button onClick={() => setViewingMed(med)} className="p-2.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-all border border-transparent hover:border-blue-100" title="Show Details"><Eye size={18} /></button>
                          {isAdmin && (<>
                            <button onClick={() => openEditModal(med)} className="p-2.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-all border border-transparent hover:border-blue-100" title="Edit"><Edit2 size={18} /></button>
                            <button onClick={() => handleDelete(med.id)} className="p-2.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all border border-transparent hover:border-red-100" title="Delete"><Trash2 size={18} /></button>
                          </>)}</div>
                      </td>
                    </motion.tr>
                  );
                })}
              </AnimatePresence>
            </tbody>
          </table>
        </div>

        <div className="md:hidden divide-y divide-gray-50">
          <AnimatePresence mode="popLayout">
            {filteredMedicines.map((med) => {
              const isLow = med.status === 'low_stock';
              const isExpired = med.status === 'expired';
              const isExpiringSoon = med.status === 'expiring_soon';
              const isOut = med.status === 'out_of_stock';
              return (
                <motion.div layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }} key={med.id} className="p-6 space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center text-blue-600 border border-blue-100 shrink-0"><Package size={20} /></div>
                      <div className="min-w-0"><p className="text-sm font-black text-gray-900 truncate">{med.name}</p><p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest truncate">{med.genericName || 'No generic name'}</p></div>
                    </div>
                    {isExpired ? <span className="px-2 py-1 text-[8px] font-black bg-red-50 text-red-600 rounded-lg uppercase border border-red-100">Expired</span>
                    : isOut ? <span className="px-2 py-1 text-[8px] font-black bg-red-50 text-red-600 rounded-lg uppercase border border-red-100">Out</span>
                    : isExpiringSoon ? <span className="px-2 py-1 text-[8px] font-black bg-orange-50 text-orange-600 rounded-lg uppercase border border-orange-100">Expiring</span>
                    : isLow ? <span className="px-2 py-1 text-[8px] font-black bg-orange-50 text-orange-600 rounded-lg uppercase border border-orange-100">Low Stock</span>
                    : <span className="px-2 py-1 text-[8px] font-black bg-green-50 text-green-600 rounded-lg uppercase border border-green-100">In Stock</span>}
                  </div>
                  <div className="grid grid-cols-2 gap-4 py-2">
                    <div><p className="text-[8px] text-gray-400 font-bold uppercase tracking-widest mb-1">Stock Level</p><p className={cn('text-xs font-black', isLow ? 'text-orange-600' : 'text-gray-900')}>{med.quantity} {med.unitPackSize || 'Units'}</p></div>
                    <div><p className="text-[8px] text-gray-400 font-bold uppercase tracking-widest mb-1">Selling Price</p><p className="text-xs font-black text-gray-900">{formatCurrency(med.sellingPrice)}</p></div>
                    <div><p className="text-[8px] text-gray-400 font-bold uppercase tracking-widest mb-1">Expiry Date</p><p className={cn('text-xs font-bold', isExpired ? 'text-red-600' : isExpiringSoon ? 'text-orange-600' : 'text-gray-700')}>{format(new Date(med.expiryDate), 'MMM dd, yyyy')}</p></div>
                    <div><p className="text-[8px] text-gray-400 font-bold uppercase tracking-widest mb-1">Batch</p><p className="text-xs font-black text-gray-900 truncate">{med.batchLotNumber || 'N/A'}</p></div>
                  </div>
                  <div className="flex items-center gap-2 pt-2">
                      <button onClick={() => setViewingMed(med)} className="flex-1 py-2.5 bg-gray-50 text-gray-600 text-[10px] font-black uppercase tracking-widest rounded-xl hover:bg-blue-50 hover:text-blue-600 transition-all flex items-center justify-center gap-2"><Eye size={14} /> Show</button>
                      {isAdmin && (<>
                        <button onClick={() => openEditModal(med)} className="flex-1 py-2.5 bg-gray-50 text-gray-600 text-[10px] font-black uppercase tracking-widest rounded-xl hover:bg-blue-50 hover:text-blue-600 transition-all flex items-center justify-center gap-2"><Edit2 size={14} /> Edit</button>
                        <button onClick={() => handleDelete(med.id)} className="flex-1 py-2.5 bg-gray-50 text-gray-600 text-[10px] font-black uppercase tracking-widest rounded-xl hover:bg-red-50 hover:text-red-600 transition-all flex items-center justify-center gap-2"><Trash2 size={14} /> Delete</button>
                      </>)}</div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
        {filteredMedicines.length === 0 && (
          <div className="px-8 py-20 text-center"><div className="flex flex-col items-center"><div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center text-gray-200 mb-4"><Package size={40} /></div><p className="text-sm text-gray-400 font-bold uppercase tracking-widest">No medicines found</p><p className="text-xs text-gray-400 mt-1">Try adjusting your search or filters</p></div></div>
        )}
      </div>

      <datalist id="medicine-category-options">
        {categoryOptions.map((option) => <option key={option} value={option} />)}
      </datalist>
      <datalist id="medicine-supplier-options">
        {supplierOptions.map((option) => <option key={option} value={option} />)}
      </datalist>

      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={requestCloseModal} className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="relative z-10 bg-white rounded-[2rem] shadow-2xl w-full max-w-5xl overflow-hidden border border-white max-h-[92vh] flex flex-col">
              <div className="px-6 md:px-8 py-6 border-b border-gray-50 flex items-center justify-between bg-gray-50/30">
                <div><h3 className="text-xl font-black text-gray-900 tracking-tight">{editingMed ? 'Edit Medicine' : 'Add New Medicine'}</h3><p className="text-xs text-gray-500 font-medium">Complete the inventory and purchasing details below.</p></div>
                <button type="button" onClick={requestCloseModal} className="w-10 h-10 flex items-center justify-center bg-white border border-gray-100 rounded-2xl text-gray-400 hover:text-gray-600 hover:shadow-md transition-all focus:outline-none focus:ring-4 focus:ring-blue-500/10"><X size={20} /></button>
              </div>
              <form onSubmit={handleSubmit} className="p-6 md:p-8 space-y-6 overflow-y-auto">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 md:gap-6">
                  <div className="space-y-1.5 relative">
                    <label htmlFor="medicine-name" className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">Medicine Name *</label>
                    <div className="relative">
                      <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                      <input
                        id="medicine-name"
                        type="text"
                        value={formData.name}
                        onChange={(e) => updateMedicineName(e.target.value)}
                        onFocus={() => formData.name.trim().length >= 2 && setIsAutocompleteOpen(true)}
                        className={cn('w-full pl-11 pr-4 py-3 bg-gray-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 outline-none text-gray-900 font-medium placeholder:text-gray-300', formErrors.name && 'border-rose-300 bg-rose-50/50')}
                        placeholder="Type at least 2 characters"
                        aria-invalid={Boolean(formErrors.name)}
                        aria-describedby={formErrors.name ? 'medicine-name-error' : undefined}
                        autoComplete="off"
                      />
                      {masterSearchLoading && <Loader2 className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 animate-spin" size={18} />}
                    </div>
                    {isAutocompleteOpen && (masterResults.length > 0 || masterSearchLoading) && (
                      <div className="absolute z-20 mt-2 w-full overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-xl shadow-gray-200/70">
                        {masterResults.slice(0, 10).map((medicine) => (
                          <button
                            key={medicine.id}
                            type="button"
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => selectMasterMedicine(medicine)}
                            className="w-full px-4 py-3 text-left hover:bg-blue-50 transition-colors border-b border-gray-50 last:border-b-0"
                          >
                            <p className="text-sm font-black text-gray-900">{medicine.brand_name} - {medicine.generic_name}</p>
                            <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400">{[medicine.strength, medicine.dosage_form, medicine.manufacturer].filter(Boolean).join(' • ')}</p>
                          </button>
                        ))}
                      </div>
                    )}
                    {formErrors.name && <p id="medicine-name-error" className="text-xs font-bold text-rose-600 ml-1">{formErrors.name}</p>}
                  </div>
                  {renderField('genericName', 'Generic Name', { placeholder: 'e.g. Acetaminophen' })}
                  {renderField('brandManufacturer', 'Brand / Manufacturer', { placeholder: 'e.g. GSK' })}
                  {renderField('category', 'Type / Category', { required: true, placeholder: 'Search or enter type', list: 'medicine-category-options' })}
                  {renderField('strength', 'Strength', { required: true, placeholder: 'e.g. 500mg' })}
                  <div className="space-y-1.5">
                    <label htmlFor="medicine-dosageForm" className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">Dosage Form *</label>
                    <select id="medicine-dosageForm" value={formData.dosageForm} onChange={(e) => updateField('dosageForm', e.target.value)} className={cn('w-full px-4 py-3 bg-gray-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 outline-none text-gray-900 font-medium', formErrors.dosageForm && 'border-rose-300 bg-rose-50/50')} aria-invalid={Boolean(formErrors.dosageForm)} aria-describedby={formErrors.dosageForm ? 'medicine-dosageForm-error' : undefined}>
                      <option value="">Select dosage form</option>
                      {dosageFormOptions.map((option) => <option key={option} value={option}>{option}</option>)}
                    </select>
                    {formErrors.dosageForm && <p id="medicine-dosageForm-error" className="text-xs font-bold text-rose-600 ml-1">{formErrors.dosageForm}</p>}
                  </div>
                  {renderField('batchLotNumber', 'Batch / Lot Number', { placeholder: 'e.g. LOT-2026-08' })}
                  <div className="space-y-1.5">
                    <label htmlFor="medicine-barcode" className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">Barcode / SKU</label>
                    <div className="flex gap-3">
                      <div className="relative flex-1 group">
                        <Barcode className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-blue-600 transition-colors" size={20} />
                        <input id="medicine-barcode" type="text" value={formData.barcode} onChange={(e) => updateField('barcode', e.target.value)} className="w-full pl-12 pr-4 py-3 bg-gray-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 outline-none text-gray-900 font-medium" placeholder="Scan or type code" />
                      </div>
                      <button type="button" onClick={() => setIsScannerOpen(true)} className="w-12 h-12 flex items-center justify-center bg-blue-50 text-blue-600 rounded-2xl hover:bg-blue-100 transition-all active:scale-95 border border-blue-100 focus:outline-none focus:ring-4 focus:ring-blue-500/10" aria-label="Scan barcode"><Scan size={24} /></button>
                    </div>
                  </div>
                  {renderField('supplier', 'Supplier', { required: true, placeholder: 'Search or enter supplier', list: 'medicine-supplier-options' })}
                  {renderField('purchaseDate', 'Purchase Date', { required: true, type: 'date' })}
                  {renderField('purchasePrice', 'Purchase Price (£)', { required: true, type: 'number', min: '0', step: '0.01', placeholder: '0.00' })}
                  {renderField('sellingPrice', 'Selling Price (£)', { required: true, type: 'number', min: '0', step: '0.01', placeholder: '0.00' })}
                  {renderField('quantity', 'Quantity', { required: true, type: 'number', min: '0', step: '1', placeholder: '0' })}
                  {renderField('unitPackSize', 'Unit / Pack Size', { required: true, placeholder: 'e.g. strips, bottles, box of 20' })}
                  {renderField('expiryDate', 'Expiry Date', { required: true, type: 'date', min: today() })}
                  {renderField('reorderLevel', 'Reorder Level', { type: 'number', min: '0', step: '1', placeholder: '10' })}
                  {renderField('storageLocation', 'Storage Location', { placeholder: 'e.g. Shelf A-3, fridge' })}
                  {renderField('notes', 'Notes', { placeholder: 'Storage guidance, supplier notes, or handling instructions...', textarea: true })}
                </div>
                {Number(formData.sellingPrice) < Number(formData.purchasePrice) && formData.sellingPrice && formData.purchasePrice && (
                  <div className="flex items-start gap-3 rounded-2xl border border-orange-100 bg-orange-50 p-4 text-sm font-medium text-orange-700">
                    <AlertTriangle size={18} className="mt-0.5 shrink-0" />
                    Selling price is lower than purchase price. You can continue, but this item may be sold at a loss.
                  </div>
                )}
                <div className="pt-2 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-3">
                  <button type="button" onClick={requestCloseModal} className="px-6 py-3 text-sm font-bold text-gray-500 hover:text-gray-700 hover:bg-gray-50 rounded-2xl transition-colors focus:outline-none focus:ring-4 focus:ring-blue-500/10">Cancel</button>
                  <button type="submit" disabled={submitting} className="px-8 py-3 bg-blue-600 text-white text-sm font-bold rounded-2xl hover:bg-blue-700 transition-all shadow-lg shadow-blue-200 disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98] flex items-center justify-center gap-2">
                    {submitting ? <><Loader2 className="animate-spin" size={20} /> Saving...</> : <>{editingMed ? 'Update Inventory' : 'Add to Inventory'}<ArrowUpRight size={18} /></>}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {viewingMed && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setViewingMed(null)} className="absolute inset-0 bg-black/40 backdrop-blur-sm" />
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="relative z-10 bg-white rounded-[2rem] shadow-2xl w-full max-w-3xl overflow-hidden border border-white max-h-[92vh] flex flex-col">
              <div className="px-6 md:px-8 py-6 border-b border-gray-50 flex items-center justify-between bg-gray-50/30">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center text-blue-600 border border-blue-100"><Package size={24} /></div>
                  <div>
                    <h3 className="text-xl font-black text-gray-900 tracking-tight">{viewingMed.name}</h3>
                    <p className="text-xs text-gray-500 font-medium">{viewingMed.genericName || 'No generic name'}{viewingMed.strength ? ` • ${viewingMed.strength}` : ''}</p>
                  </div>
                </div>
                <button type="button" onClick={() => setViewingMed(null)} className="w-10 h-10 flex items-center justify-center bg-white border border-gray-100 rounded-2xl text-gray-400 hover:text-gray-600 hover:shadow-md transition-all focus:outline-none focus:ring-4 focus:ring-blue-500/10"><X size={20} /></button>
              </div>
              <div className="p-6 md:p-8 space-y-6 overflow-y-auto">
                {/* Status badge */}
                <div>
                  {viewingMed.status === 'expired' ? <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-bold bg-red-50 text-red-600 rounded-xl uppercase tracking-wider border border-red-100"><AlertCircle size={12} /> Expired</span>
                  : viewingMed.status === 'out_of_stock' ? <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-bold bg-red-50 text-red-600 rounded-xl uppercase tracking-wider border border-red-100"><AlertCircle size={12} /> Out of Stock</span>
                  : viewingMed.status === 'expiring_soon' ? <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-bold bg-orange-50 text-orange-600 rounded-xl uppercase tracking-wider border border-orange-100"><AlertCircle size={12} /> Expiring Soon</span>
                  : viewingMed.status === 'low_stock' ? <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-bold bg-orange-50 text-orange-600 rounded-xl uppercase tracking-wider border border-orange-100"><AlertCircle size={12} /> Low Stock</span>
                  : <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-bold bg-green-50 text-green-600 rounded-xl uppercase tracking-wider border border-green-100"><div className="w-1.5 h-1.5 bg-green-600 rounded-full" /> In Stock</span>}
                </div>

                {/* Detail grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  {(
                    [
                      ['Medicine Name', viewingMed.name],
                      ['Category', viewingMed.category || '—'],
                      ['Generic Name', viewingMed.genericName || '—'],
                      ['Strength', viewingMed.strength || '—'],
                      ['Dosage Form', viewingMed.dosageForm || '—'],
                      ['Brand / Manufacturer', viewingMed.brandManufacturer || '—'],
                      ['Batch / Lot Number', viewingMed.batchLotNumber || '—'],
                      ['Barcode / SKU', viewingMed.barcode || '—'],
                      ['Supplier', viewingMed.supplier || '—'],
                      ['Unit / Pack Size', viewingMed.unitPackSize || '—'],
                    ] as [string, string][]
                  ).map(([label, value]) => (
                    <div key={label} className="space-y-1">
                      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">{label}</p>
                      <p className="text-sm font-black text-gray-900">{value}</p>
                    </div>
                  ))}
                </div>

                {/* Numeric / date details */}
                <div className="border-t border-gray-100 pt-5">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-5">
                    <div className="bg-blue-50/50 rounded-2xl p-4 space-y-1">
                      <p className="text-[10px] font-bold text-blue-400 uppercase tracking-widest">Stock Quantity</p>
                      <p className="text-lg font-black text-blue-600">{viewingMed.quantity}</p>
                    </div>
                    <div className="bg-blue-50/50 rounded-2xl p-4 space-y-1">
                      <p className="text-[10px] font-bold text-blue-400 uppercase tracking-widest">Reorder Level</p>
                      <p className="text-lg font-black text-gray-900">{viewingMed.reorderLevel ?? 0}</p>
                    </div>
                    <div className="bg-blue-50/50 rounded-2xl p-4 space-y-1">
                      <p className="text-[10px] font-bold text-blue-400 uppercase tracking-widest">Selling Price</p>
                      <p className="text-lg font-black text-green-600">{formatCurrency(viewingMed.sellingPrice)}</p>
                    </div>
                    <div className="bg-blue-50/50 rounded-2xl p-4 space-y-1">
                      <p className="text-[10px] font-bold text-blue-400 uppercase tracking-widest">Purchase Price</p>
                      <p className="text-lg font-black text-gray-900">{formatCurrency(viewingMed.purchasePrice)}</p>
                    </div>
                  </div>
                </div>

                {/* Dates and location */}
                <div className="border-t border-gray-100 pt-5 grid grid-cols-1 sm:grid-cols-3 gap-5">
                  <div className="space-y-1">
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Purchase Date</p>
                    <p className="text-sm font-black text-gray-900">{viewingMed.purchaseDate ? format(new Date(viewingMed.purchaseDate), 'MMM dd, yyyy') : '—'}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Expiry Date</p>
                    <p className={cn('text-sm font-black', viewingMed.status === 'expired' ? 'text-red-600' : viewingMed.status === 'expiring_soon' ? 'text-orange-600' : 'text-gray-900')}>{format(new Date(viewingMed.expiryDate), 'MMM dd, yyyy')}</p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Storage Location</p>
                    <p className="text-sm font-black text-gray-900">{viewingMed.storageLocation || '—'}</p>
                  </div>
                </div>

                {/* Notes */}
                {viewingMed.notes && (
                  <div className="border-t border-gray-100 pt-5 space-y-2">
                    <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Notes</p>
                    <p className="text-sm text-gray-700 font-medium whitespace-pre-wrap bg-gray-50 rounded-2xl p-4">{viewingMed.notes}</p>
                  </div>
                )}
              </div>
              <div className="px-6 md:px-8 py-4 border-t border-gray-50 flex justify-end bg-gray-50/30">
                <button type="button" onClick={() => setViewingMed(null)} className="px-6 py-3 text-sm font-bold text-gray-500 hover:text-gray-700 hover:bg-white rounded-2xl transition-colors">Close</button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {isScannerOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <h3 className="text-lg font-bold text-gray-900">Scan Barcode/QR Code</h3>
              <button onClick={() => setIsScannerOpen(false)} className="text-gray-400 hover:text-gray-600"><X size={24} /></button>
            </div>
            <div className="p-6"><div id="reader" className="overflow-hidden rounded-xl"></div><p className="mt-4 text-center text-sm text-gray-500">Position the barcode or QR code within the frame to scan.</p></div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Inventory;
