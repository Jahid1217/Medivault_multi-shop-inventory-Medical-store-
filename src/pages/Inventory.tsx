import React, { useEffect, useState } from 'react';
import { collection, query, where, onSnapshot, addDoc, updateDoc, deleteDoc, doc } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../components/AuthContext';
import { useLocation } from 'react-router-dom';
import { Medicine, PurchaseRecord } from '../types';
import { 
  Plus, 
  Search, 
  Filter, 
  Edit2, 
  Trash2, 
  AlertCircle,
  Download,
  Package,
  Scan,
  X,
  Barcode,
  Loader2,
  ArrowUpRight
} from 'lucide-react';
import { formatCurrency, cn, handleFirestoreError, OperationType } from '../lib/utils';
import { format, isBefore, addDays } from 'date-fns';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { motion, AnimatePresence } from 'motion/react';

const Inventory: React.FC = () => {
  const { shop, profile } = useAuth();
  const location = useLocation();
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingMed, setEditingMed] = useState<Medicine | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'active' | 'expiring' | 'expired' | 'outOfStock'>('active');
  const [isScannerOpen, setIsScannerOpen] = useState(false);

  useEffect(() => {
    if (location.state?.tab) {
      setActiveTab(location.state.tab);
    }
  }, [location.state]);

  const isAdmin = profile?.role === 'admin';

  const logAction = async (action: string, details: string) => {
    if (!shop?.id || !profile?.uid) return;
    try {
      await addDoc(collection(db, 'audit_logs'), {
        shopId: shop.id,
        userId: profile.uid,
        userName: profile.name,
        action,
        details,
        createdAt: new Date().toISOString()
      });
    } catch (error) {
      console.error("Error logging action:", error);
    }
  };

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    genericName: '',
    category: '',
    quantity: 0,
    purchasePrice: 0,
    sellingPrice: 0,
    expiryDate: '',
    supplier: '',
    barcode: ''
  });

  useEffect(() => {
    if (!shop?.id) return;
    const path = 'medicines';
    const q = query(collection(db, path), where('shopId', '==', shop.id));
    const unsub = onSnapshot(q, (snapshot) => {
      setMedicines(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Medicine)));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    });
    return unsub;
  }, [shop?.id]);

  useEffect(() => {
    let scanner: Html5QrcodeScanner | null = null;

    if (isScannerOpen) {
      scanner = new Html5QrcodeScanner(
        "reader",
        { fps: 10, qrbox: { width: 250, height: 250 } },
        /* verbose= */ false
      );

      scanner.render(
        (decodedText) => {
          setFormData(prev => ({ ...prev, barcode: decodedText }));
          setIsScannerOpen(false);
          if (scanner) scanner.clear();
        },
        (error) => {
          // console.warn(error);
        }
      );
    }

    return () => {
      if (scanner) {
        scanner.clear().catch(err => console.error("Failed to clear scanner", err));
      }
    };
  }, [isScannerOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shop?.id) return;
    setLoading(true);
    const path = 'medicines';
    try {
      if (editingMed) {
        if (!isAdmin) {
          alert("Only admins can update medicine information.");
          return;
        }
        const docPath = `${path}/${editingMed.id}`;
        await updateDoc(doc(db, path, editingMed.id), formData).catch(err => {
          handleFirestoreError(err, OperationType.UPDATE, docPath);
          throw err;
        });
        await logAction('UPDATE_MEDICINE', `Updated medicine: ${formData.name}`);
      } else {
        const docRef = await addDoc(collection(db, path), {
          ...formData,
          shopId: shop.id,
          createdAt: new Date().toISOString()
        }).catch(err => {
          handleFirestoreError(err, OperationType.CREATE, path);
          throw err;
        });
        
        // Log Purchase Record
        await addDoc(collection(db, 'purchase_records'), {
          shopId: shop.id,
          medicineId: docRef.id,
          medicineName: formData.name,
          quantity: formData.quantity,
          purchasePrice: formData.purchasePrice,
          totalCost: formData.quantity * formData.purchasePrice,
          createdAt: new Date().toISOString()
        });

        await logAction('ADD_MEDICINE', `Added new medicine: ${formData.name}`);
      }
      setIsModalOpen(false);
      setEditingMed(null);
      setFormData({
        name: '', genericName: '', category: '', quantity: 0,
        purchasePrice: 0, sellingPrice: 0, expiryDate: '', supplier: '', barcode: ''
      });
    } catch (error) {
      console.error("Error saving medicine:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!isAdmin) {
      alert("Only admins can delete medicines.");
      return;
    }
    const med = medicines.find(m => m.id === id);
    if (window.confirm('Are you sure you want to delete this medicine?')) {
      const path = `medicines/${id}`;
      try {
        await deleteDoc(doc(db, 'medicines', id)).catch(err => {
          handleFirestoreError(err, OperationType.DELETE, path);
          throw err;
        });
        await logAction('DELETE_MEDICINE', `Deleted medicine: ${med?.name || id}`);
      } catch (error) {
        console.error("Error deleting medicine:", error);
      }
    }
  };

  const filteredMedicines = medicines.filter(m => {
    const isExpired = isBefore(new Date(m.expiryDate), new Date());
    const isExpiringSoon = isBefore(new Date(m.expiryDate), addDays(new Date(), 15)) && !isExpired;
    const isOutOfStock = m.quantity === 0;
    
    // Tab filtering
    if (activeTab === 'outOfStock') {
      if (!isOutOfStock) return false;
    } else {
      // For active, expiring, and expired tabs, only show items in stock
      if (isOutOfStock) return false;
      
      if (activeTab === 'active' && isExpired) return false;
      if (activeTab === 'expiring' && !isExpiringSoon) return false;
      if (activeTab === 'expired' && !isExpired) return false;
    }

    // Search filtering
    return m.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
           m.genericName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
           m.barcode?.includes(searchTerm);
  });

  return (
    <div className="space-y-8 pb-8">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Inventory Management</h1>
          <p className="text-gray-500 font-medium">Manage your medicines, stock levels, and expiry dates</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button className="flex items-center gap-2 px-5 py-2.5 bg-white border border-gray-200 rounded-2xl text-sm font-bold text-gray-600 hover:bg-gray-50 transition-all shadow-sm active:scale-[0.98]">
            <Download size={18} className="text-blue-500" />
            Export CSV
          </button>
          <button 
            onClick={() => {
              setEditingMed(null);
              setFormData({
                name: '', genericName: '', category: '', quantity: 0,
                purchasePrice: 0, sellingPrice: 0, expiryDate: '', supplier: '', barcode: ''
              });
              setIsModalOpen(true);
            }}
            className="flex items-center gap-2 px-6 py-2.5 bg-blue-600 text-white rounded-2xl text-sm font-bold hover:bg-blue-700 transition-all shadow-lg shadow-blue-200 active:scale-[0.98]"
          >
            <Plus size={18} />
            Add New Medicine
          </button>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="bg-white p-4 rounded-3xl border border-gray-100 shadow-sm shadow-gray-200/50 flex flex-col md:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
          <input
            type="text"
            placeholder="Search by name, generic, or barcode..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-12 pr-4 py-3 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-600 outline-none transition-all text-gray-900 placeholder-gray-400 font-medium"
          />
        </div>
        <div className="flex items-center gap-2 p-1 bg-gray-50 rounded-2xl">
          <button
            onClick={() => setActiveTab('active')}
            className={cn(
              "px-6 py-2 text-xs font-bold uppercase tracking-widest rounded-xl transition-all",
              activeTab === 'active' ? "bg-white text-blue-600 shadow-sm" : "text-gray-400 hover:text-gray-600"
            )}
          >
            Active
          </button>
          <button
            onClick={() => setActiveTab('expiring')}
            className={cn(
              "px-6 py-2 text-xs font-bold uppercase tracking-widest rounded-xl transition-all",
              activeTab === 'expiring' ? "bg-white text-orange-600 shadow-sm" : "text-gray-400 hover:text-gray-600"
            )}
          >
            Expiring
          </button>
          <button
            onClick={() => setActiveTab('expired')}
            className={cn(
              "px-6 py-2 text-xs font-bold uppercase tracking-widest rounded-xl transition-all",
              activeTab === 'expired' ? "bg-white text-red-600 shadow-sm" : "text-gray-400 hover:text-gray-600"
            )}
          >
            Expired
          </button>
          <button
            onClick={() => setActiveTab('outOfStock')}
            className={cn(
              "px-6 py-2 text-xs font-bold uppercase tracking-widest rounded-xl transition-all",
              activeTab === 'outOfStock' ? "bg-white text-gray-900 shadow-sm" : "text-gray-400 hover:text-gray-600"
            )}
          >
            Out of Stock
          </button>
        </div>
      </div>

      {/* Inventory List (Table on Desktop, Cards on Mobile) */}
      <div className="bg-white rounded-[2.5rem] border border-gray-100 shadow-sm shadow-gray-200/50 overflow-hidden">
        {/* Desktop Table View */}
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
                  const isLow = med.quantity <= 10;
                  const isExpired = isBefore(new Date(med.expiryDate), new Date());
                  const isExpiringSoon = isBefore(new Date(med.expiryDate), addDays(new Date(), 15)) && !isExpired;
                  
                  return (
                    <motion.tr 
                      layout
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      key={med.id} 
                      className="hover:bg-gray-50/50 transition-colors group"
                    >
                      <td className="px-8 py-6">
                        <div className="flex items-center gap-4">
                          <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center text-blue-600 border border-blue-100 group-hover:bg-white transition-colors">
                            <Package size={24} />
                          </div>
                          <div>
                            <p className="text-sm font-black text-gray-900 tracking-tight group-hover:text-blue-600 transition-colors">{med.name}</p>
                            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">{med.genericName || 'No generic name'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-8 py-6">
                        <div className="flex flex-col">
                          <span className={cn(
                            "text-sm font-black tracking-tight",
                            isLow ? "text-orange-600" : "text-gray-900"
                          )}>
                            {med.quantity} Units
                          </span>
                          <span className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">{med.category}</span>
                        </div>
                      </td>
                      <td className="px-8 py-6">
                        <div className="flex flex-col">
                          <span className="text-sm font-black text-gray-900 tracking-tight">{formatCurrency(med.sellingPrice)}</span>
                          <span className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">Cost: {formatCurrency(med.purchasePrice)}</span>
                        </div>
                      </td>
                      <td className="px-8 py-6">
                        <div className="flex flex-col">
                          <span className={cn(
                            "text-sm font-bold",
                            isExpired ? "text-red-600" : 
                            isExpiringSoon ? "text-orange-600" : "text-gray-700"
                          )}>
                            {format(new Date(med.expiryDate), 'MMM dd, yyyy')}
                          </span>
                          <span className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">Valid Until</span>
                        </div>
                      </td>
                      <td className="px-8 py-6">
                        {isExpired ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-bold bg-red-50 text-red-600 rounded-xl uppercase tracking-wider border border-red-100">
                            <AlertCircle size={12} /> Expired
                          </span>
                        ) : isExpiringSoon ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-bold bg-orange-50 text-orange-600 rounded-xl uppercase tracking-wider border border-orange-100">
                            <AlertCircle size={12} /> Expiring
                          </span>
                        ) : isLow ? (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-bold bg-orange-50 text-orange-600 rounded-xl uppercase tracking-wider border border-orange-100">
                            <AlertCircle size={12} /> Low Stock
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-bold bg-green-50 text-green-600 rounded-xl uppercase tracking-wider border border-green-100">
                            <div className="w-1.5 h-1.5 bg-green-600 rounded-full animate-pulse" /> In Stock
                          </span>
                        )}
                      </td>
                      <td className="px-8 py-6 text-right">
                        <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-all transform translate-x-2 group-hover:translate-x-0">
                          {isAdmin && (
                            <>
                              <button 
                                onClick={() => {
                                  setEditingMed(med);
                                  setFormData({
                                    name: med.name,
                                    genericName: med.genericName || '',
                                    category: med.category || '',
                                    quantity: med.quantity,
                                    purchasePrice: med.purchasePrice,
                                    sellingPrice: med.sellingPrice,
                                    expiryDate: med.expiryDate,
                                    supplier: med.supplier || '',
                                    barcode: med.barcode || ''
                                  });
                                  setIsModalOpen(true);
                                }}
                                className="p-2.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-all border border-transparent hover:border-blue-100"
                                title="Edit"
                              >
                                <Edit2 size={18} />
                              </button>
                              <button 
                                onClick={() => handleDelete(med.id)}
                                className="p-2.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all border border-transparent hover:border-red-100"
                                title="Delete"
                              >
                                <Trash2 size={18} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </motion.tr>
                  );
                })}
              </AnimatePresence>
            </tbody>
          </table>
        </div>

        {/* Mobile Card View */}
        <div className="md:hidden divide-y divide-gray-50">
          <AnimatePresence mode="popLayout">
            {filteredMedicines.map((med) => {
              const isLow = med.quantity <= 10;
              const isExpired = isBefore(new Date(med.expiryDate), new Date());
              const isExpiringSoon = isBefore(new Date(med.expiryDate), addDays(new Date(), 15)) && !isExpired;
              
              return (
                <motion.div
                  layout
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  key={med.id}
                  className="p-6 space-y-4 active:bg-gray-50 transition-colors"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center text-blue-600 border border-blue-100">
                        <Package size={20} />
                      </div>
                      <div>
                        <p className="text-sm font-black text-gray-900 tracking-tight">{med.name}</p>
                        <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">{med.genericName || 'No generic name'}</p>
                      </div>
                    </div>
                    {isExpired ? (
                      <span className="px-2 py-1 text-[8px] font-black bg-red-50 text-red-600 rounded-lg uppercase tracking-wider border border-red-100">Expired</span>
                    ) : isExpiringSoon ? (
                      <span className="px-2 py-1 text-[8px] font-black bg-orange-50 text-orange-600 rounded-lg uppercase tracking-wider border border-orange-100">Expiring</span>
                    ) : isLow ? (
                      <span className="px-2 py-1 text-[8px] font-black bg-orange-50 text-orange-600 rounded-lg uppercase tracking-wider border border-orange-100">Low Stock</span>
                    ) : (
                      <span className="px-2 py-1 text-[8px] font-black bg-green-50 text-green-600 rounded-lg uppercase tracking-wider border border-green-100">In Stock</span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-4 py-2">
                    <div>
                      <p className="text-[8px] text-gray-400 font-bold uppercase tracking-widest mb-1">Stock Level</p>
                      <p className={cn("text-xs font-black tracking-tight", isLow ? "text-orange-600" : "text-gray-900")}>
                        {med.quantity} Units <span className="text-[10px] text-gray-400 font-medium lowercase">({med.category})</span>
                      </p>
                    </div>
                    <div>
                      <p className="text-[8px] text-gray-400 font-bold uppercase tracking-widest mb-1">Selling Price</p>
                      <p className="text-xs font-black text-gray-900 tracking-tight">{formatCurrency(med.sellingPrice)}</p>
                    </div>
                    <div>
                      <p className="text-[8px] text-gray-400 font-bold uppercase tracking-widest mb-1">Expiry Date</p>
                      <p className={cn("text-xs font-bold", isExpired ? "text-red-600" : isExpiringSoon ? "text-orange-600" : "text-gray-700")}>
                        {format(new Date(med.expiryDate), 'MMM dd, yyyy')}
                      </p>
                    </div>
                    <div>
                      <p className="text-[8px] text-gray-400 font-bold uppercase tracking-widest mb-1">Purchase Price</p>
                      <p className="text-xs font-black text-gray-900 tracking-tight">{formatCurrency(med.purchasePrice)}</p>
                    </div>
                  </div>

                  {isAdmin && (
                    <div className="flex items-center gap-2 pt-2">
                      <button 
                        onClick={() => {
                          setEditingMed(med);
                          setFormData({
                            name: med.name,
                            genericName: med.genericName || '',
                            category: med.category || '',
                            quantity: med.quantity,
                            purchasePrice: med.purchasePrice,
                            sellingPrice: med.sellingPrice,
                            expiryDate: med.expiryDate,
                            supplier: med.supplier || '',
                            barcode: med.barcode || ''
                          });
                          setIsModalOpen(true);
                        }}
                        className="flex-1 py-2.5 bg-gray-50 text-gray-600 text-[10px] font-black uppercase tracking-widest rounded-xl hover:bg-blue-50 hover:text-blue-600 transition-all flex items-center justify-center gap-2"
                      >
                        <Edit2 size={14} /> Edit
                      </button>
                      <button 
                        onClick={() => handleDelete(med.id)}
                        className="flex-1 py-2.5 bg-gray-50 text-gray-600 text-[10px] font-black uppercase tracking-widest rounded-xl hover:bg-red-50 hover:text-red-600 transition-all flex items-center justify-center gap-2"
                      >
                        <Trash2 size={14} /> Delete
                      </button>
                    </div>
                  )}
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>

        {filteredMedicines.length === 0 && (
          <div className="px-8 py-20 text-center">
            <div className="flex flex-col items-center">
              <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center text-gray-200 mb-4">
                <Package size={40} />
              </div>
              <p className="text-sm text-gray-400 font-bold uppercase tracking-widest">No medicines found</p>
              <p className="text-xs text-gray-400 mt-1">Try adjusting your search or filters</p>
            </div>
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm animate-in fade-in duration-200">
          <motion.div 
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            className="bg-white rounded-[2rem] shadow-2xl w-full max-w-2xl overflow-hidden border border-white"
          >
            <div className="px-8 py-6 border-b border-gray-50 flex items-center justify-between bg-gray-50/30">
              <div>
                <h3 className="text-xl font-black text-gray-900 tracking-tight">
                  {editingMed ? 'Edit Medicine' : 'Add New Medicine'}
                </h3>
                <p className="text-xs text-gray-500 font-medium">Fill in the details below to update your inventory</p>
              </div>
              <button 
                onClick={() => setIsModalOpen(false)} 
                className="w-10 h-10 flex items-center justify-center bg-white border border-gray-100 rounded-2xl text-gray-400 hover:text-gray-600 hover:shadow-md transition-all"
              >
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-8 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">Medicine Name *</label>
                  <input
                    required
                    type="text"
                    value={formData.name}
                    onChange={(e) => setFormData({...formData, name: e.target.value})}
                    className="w-full px-4 py-3 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-600 outline-none text-gray-900 font-medium transition-all"
                    placeholder="e.g. Paracetamol"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">Generic Name</label>
                  <input
                    type="text"
                    value={formData.genericName}
                    onChange={(e) => setFormData({...formData, genericName: e.target.value})}
                    className="w-full px-4 py-3 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-600 outline-none text-gray-900 font-medium transition-all"
                    placeholder="e.g. Acetaminophen"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">Category</label>
                  <input
                    type="text"
                    value={formData.category}
                    onChange={(e) => setFormData({...formData, category: e.target.value})}
                    className="w-full px-4 py-3 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-600 outline-none text-gray-900 font-medium transition-all"
                    placeholder="e.g. Painkiller"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">Quantity *</label>
                  <input
                    required
                    type="number"
                    value={formData.quantity || ''}
                    onChange={(e) => {
                      const val = parseInt(e.target.value);
                      setFormData({...formData, quantity: isNaN(val) ? 0 : val});
                    }}
                    className="w-full px-4 py-3 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-600 outline-none text-gray-900 font-black transition-all"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">Purchase Price ($) *</label>
                  <input
                    required
                    type="number"
                    step="0.01"
                    value={formData.purchasePrice || ''}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      setFormData({...formData, purchasePrice: isNaN(val) ? 0 : val});
                    }}
                    className="w-full px-4 py-3 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-600 outline-none text-gray-900 font-black transition-all"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">Selling Price ($) *</label>
                  <input
                    required
                    type="number"
                    step="0.01"
                    value={formData.sellingPrice || ''}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      setFormData({...formData, sellingPrice: isNaN(val) ? 0 : val});
                    }}
                    className="w-full px-4 py-3 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-600 outline-none text-gray-900 font-black transition-all"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">Expiry Date *</label>
                  <input
                    required
                    type="date"
                    value={formData.expiryDate}
                    onChange={(e) => setFormData({...formData, expiryDate: e.target.value})}
                    className="w-full px-4 py-3 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-600 outline-none text-gray-900 font-bold transition-all"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">Barcode / SKU</label>
                  <div className="flex gap-3">
                    <div className="relative flex-1 group">
                      <Barcode className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-blue-600 transition-colors" size={20} />
                      <input
                        type="text"
                        value={formData.barcode}
                        onChange={(e) => setFormData({...formData, barcode: e.target.value})}
                        className="w-full pl-12 pr-4 py-3 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-600 outline-none text-gray-900 font-medium transition-all"
                        placeholder="Scan or type code"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsScannerOpen(true)}
                      className="w-12 h-12 flex items-center justify-center bg-blue-50 text-blue-600 rounded-2xl hover:bg-blue-100 transition-all active:scale-95 border border-blue-100"
                    >
                      <Scan size={24} />
                    </button>
                  </div>
                </div>
              </div>
              <div className="pt-6 flex items-center justify-end gap-4">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-6 py-3 text-sm font-bold text-gray-400 hover:text-gray-600 transition-colors"
                >
                  Discard Changes
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-8 py-3 bg-blue-600 text-white text-sm font-bold rounded-2xl hover:bg-blue-700 transition-all shadow-lg shadow-blue-200 disabled:opacity-50 active:scale-[0.98]"
                >
                  {loading ? (
                    <Loader2 className="animate-spin" size={20} />
                  ) : (
                    editingMed ? 'Update Inventory' : 'Add to Inventory'
                  )}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}

      {/* Scanner Modal */}
      {isScannerOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <h3 className="text-lg font-bold text-gray-900">Scan Barcode/QR Code</h3>
              <button onClick={() => setIsScannerOpen(false)} className="text-gray-400 hover:text-gray-600">
                <X size={24} />
              </button>
            </div>
            <div className="p-6">
              <div id="reader" className="overflow-hidden rounded-xl"></div>
              <p className="mt-4 text-center text-sm text-gray-500">
                Position the barcode or QR code within the frame to scan.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Inventory;
