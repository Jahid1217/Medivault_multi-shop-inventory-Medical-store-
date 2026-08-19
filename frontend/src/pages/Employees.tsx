// ============================================================
// Employees — Staff Management (Admin Only)
// ============================================================
// Admin-only page for managing pharmacy employee accounts:
//   - Employee cards with name, email, salary, and status
//   - Add/Edit/Delete employee accounts
//   - Profile picture upload (JPG/PNG, max 2MB)
//   - NID document upload (JPG/PNG/PDF, max 5MB)
//   - Employee detail modal with document preview/download
//   - Search by name, email, ID, role, or status
//   - Status filter (All, Active, Inactive)
//
// Non-admin users see an "Access Restricted" page.
// File uploads are converted to data URLs and sent as JSON payloads.
// ============================================================

import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../components/AuthContext';
import { API_BASE, api, getToken } from '../lib/apiClient';
import { Employee } from '../types';
import {
  Search, Plus, Mail, Shield, Edit2, Trash2, Briefcase, X, Loader2,
  ArrowUpRight, Users, Eye, Phone, MapPin, FileText, Image, Download
} from 'lucide-react';
import { formatCurrency, cn } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import { useToast } from '../components/ToastContext';
import LoadingScreen from '../components/LoadingScreen';

interface EmployeeFormData {
  name: string;
  email: string;
  password: string;
  phone: string;
  address: string;
  status: 'active' | 'inactive';
  salary: number;
  nidNumber: string;
  profilePicture?: UploadPayload;
  nidDocument?: UploadPayload;
}

interface UploadPayload {
  name: string;
  dataUrl: string;
}

const emptyForm: EmployeeFormData = {
  name: '',
  email: '',
  password: '',
  phone: '',
  address: '',
  status: 'active',
  salary: 0,
  nidNumber: '',
};

/**
 * Converts a File to a data URL payload for JSON-based upload.
 * Validates file type and size before reading.
 */
const fileToPayload = (file: File, maxSize: number, allowed: string[]) => new Promise<UploadPayload>((resolve, reject) => {
  if (!allowed.includes(file.type)) {
    reject(new Error('Unsupported file type.'));
    return;
  }
  if (file.size > maxSize) {
    reject(new Error('Selected file is too large.'));
    return;
  }
  const reader = new FileReader();
  reader.onload = () => resolve({ name: file.name, dataUrl: String(reader.result) });
  reader.onerror = () => reject(new Error('Could not read selected file.'));
  reader.readAsDataURL(file);
});

/** Extracts up to 2 initials from a name for avatar display */
const initialsFor = (name: string) => name.split(' ').filter(Boolean).map((part) => part[0]).join('').slice(0, 2).toUpperCase() || 'U';

/** Builds a URL path with optional query parameters (filters out undefined values) */
const withQuery = (path: string, params: Record<string, string | undefined>) => {
  const entries = Object.entries(params).filter(([, value]) => value);
  if (entries.length === 0) return path;
  const separator = path.includes('?') ? '&' : '?';
  return `${path}${separator}${entries.map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value || '')}`).join('&')}`;
};

/**
 * Fetches a binary file (profile picture or NID document) from the API
 * and returns a blob object URL for display in the browser.
 */
const fetchSecureBlobUrl = async (path: string) => {
  const token = getToken();
  const response = await fetch(`${API_BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('Document failed to load.');
  return URL.createObjectURL(await response.blob());
};

const Employees: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();

  // --------------------------------------------------------------
  // State
  // --------------------------------------------------------------
  const [employees, setEmployees] = useState<Employee[]>([]);          // All employees from API
  const [searchTerm, setSearchTerm] = useState('');                    // Search filter
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all'); // Status filter
  const [isModalOpen, setIsModalOpen] = useState(false);              // Add/Edit modal
  const [viewEmployee, setViewEmployee] = useState<Employee | null>(null); // View detail modal
  const [editingEmp, setEditingEmp] = useState<Employee | null>(null); // Employee being edited
  const [loading, setLoading] = useState(false);                       // Form submission loading
  const [detailLoading, setDetailLoading] = useState(false);           // Detail fetch loading
  const [pageLoading, setPageLoading] = useState(true);                // Initial page load
  const [formData, setFormData] = useState<EmployeeFormData>(emptyForm); // Form data for add/edit
  const [viewProfileUrl, setViewProfileUrl] = useState<string | null>(null); // Profile picture blob URL
  const [viewDocumentUrl, setViewDocumentUrl] = useState<string | null>(null); // NID document blob URL
  const isAdminUser = user?.role === 'admin';

  // --------------------------------------------------------------
  // Data Fetching
  // --------------------------------------------------------------
  /** Fetches all employees for the current shop (admin only) */
  const fetchEmployees = async () => {
    try {
      const data = await api.get<Employee[]>('/employees');
      setEmployees(data);
    } catch {
      showToast({ type: 'error', title: 'Employees could not load', message: 'Please refresh the page or try again shortly.' });
    } finally {
      setPageLoading(false);
    }
  };

  useEffect(() => { if (isAdminUser) fetchEmployees(); }, [isAdminUser]);

  // Cleanup blob URLs when component unmounts to prevent memory leaks
  useEffect(() => () => {
    if (viewProfileUrl) URL.revokeObjectURL(viewProfileUrl);
    if (viewDocumentUrl) URL.revokeObjectURL(viewDocumentUrl);
  }, [viewProfileUrl, viewDocumentUrl]);

  // --------------------------------------------------------------
  // Filtering
  // --------------------------------------------------------------
  // Memoized employee list filtered by search term and status.
  const filteredEmployees = useMemo(() => employees.filter((employee) => {
    const term = searchTerm.toLowerCase();
    const matchesSearch = employee.name.toLowerCase().includes(term) ||
      employee.email.toLowerCase().includes(term) ||
      employee.uid.toLowerCase().includes(term) ||
      employee.status.toLowerCase().includes(term) ||
      employee.role.toLowerCase().includes(term);
    const matchesStatus = statusFilter === 'all' || employee.status === statusFilter;
    return matchesSearch && matchesStatus;
  }), [employees, searchTerm, statusFilter]);

  // Total monthly payroll for all employees
  const totalSalary = employees.reduce((sum, employee) => sum + (employee.salary || 0), 0);

  const openCreate = () => {
    setEditingEmp(null);
    setFormData(emptyForm);
    setIsModalOpen(true);
  };

  /** Opens edit modal with pre-filled form data from employee detail */
  const openEdit = async (employee: Employee) => {
    setDetailLoading(true);
    try {
      const detail = await api.get<Employee>(`/employees/${employee.uid}`);
      setEditingEmp(detail);
      setFormData({
        name: detail.name,
        email: detail.email,
        password: '', // Password is not pre-filled for security
        phone: detail.phone || '',
        address: detail.address || '',
        status: detail.status || 'active',
        salary: detail.salary || 0,
        nidNumber: detail.nidNumber || '',
      });
      setIsModalOpen(true);
    } catch (error: any) {
      showToast({ type: 'error', title: 'Employee details unavailable', message: error.message || 'Could not load employee details.' });
    } finally {
      setDetailLoading(false);
    }
  };

  /** Opens read-only detail modal with profile picture and NID document preview */
  const openView = async (employee: Employee) => {
    setDetailLoading(true);
    setViewProfileUrl(null);
    setViewDocumentUrl(null);
    try {
      const detail = await api.get<Employee>(`/employees/${employee.uid}`);
      setViewEmployee(detail);
      if (detail.profilePicture) {
        try {
          setViewProfileUrl(await fetchSecureBlobUrl(withQuery(`/employees/${detail.uid}/profile-picture`, { v: detail.profilePicture.key })));
        } catch {
          showToast({ type: 'error', title: 'Profile image failed to load', message: 'The employee profile picture is unavailable.' });
        }
      }
      if (detail.nidDocument?.contentType?.startsWith('image/')) {
        try {
          setViewDocumentUrl(await fetchSecureBlobUrl(withQuery(`/employees/${detail.uid}/nid-document`, { v: detail.nidDocument.key })));
        } catch {
          showToast({ type: 'error', title: 'Document preview failed', message: 'Use View Document or Download to try again.' });
        }
      }
    } catch (error: any) {
      showToast({ type: 'error', title: 'Employee details unavailable', message: error.message || 'Could not load employee details.' });
    } finally {
      setDetailLoading(false);
    }
  };

  const closeView = () => {
    if (viewProfileUrl) URL.revokeObjectURL(viewProfileUrl);
    if (viewDocumentUrl) URL.revokeObjectURL(viewDocumentUrl);
    setViewProfileUrl(null);
    setViewDocumentUrl(null);
    setViewEmployee(null);
  };

  // --------------------------------------------------------------
  // File Upload Handlers
  // --------------------------------------------------------------
  /** Validates and stores profile picture (JPG/PNG, max 2MB) as data URL */
  const handleProfilePicture = async (file?: File) => {
    if (!file) return;
    try {
      const payload = await fileToPayload(file, 2 * 1024 * 1024, ['image/jpeg', 'image/png']);
      setFormData((current) => ({ ...current, profilePicture: payload }));
      showToast({ type: 'success', title: 'Profile picture selected', message: file.name });
    } catch (error: any) {
      showToast({ type: 'error', title: 'Invalid profile picture', message: error.message || 'Use a JPG or PNG image up to 2 MB.' });
    }
  };

  /** Validates and stores NID document (JPG/PNG/PDF, max 5MB) as data URL */
  const handleNidDocument = async (file?: File) => {
    if (!file) return;
    try {
      const payload = await fileToPayload(file, 5 * 1024 * 1024, ['image/jpeg', 'image/png', 'application/pdf']);
      setFormData((current) => ({ ...current, nidDocument: payload }));
      showToast({ type: 'success', title: 'NID document selected', message: file.name });
    } catch (error: any) {
      showToast({ type: 'error', title: 'Invalid NID document', message: error.message || 'Use JPG, PNG, or PDF up to 5 MB.' });
    }
  };

  // --------------------------------------------------------------
  // Form Validation
  // --------------------------------------------------------------
  /** Validates employee form fields before submission */
  const validateForm = () => {
    if (!formData.name.trim() || !formData.email.trim() || (!editingEmp && !formData.password.trim())) {
      showToast({ type: 'error', title: 'Missing employee details', message: 'Name, email, and password are required.' });
      return false;
    }
    if (formData.password && formData.password.length < 6) {
      showToast({ type: 'error', title: 'Password too short', message: 'Employee password must be at least 6 characters.' });
      return false;
    }
    if (formData.nidNumber && !/^\d{8,20}$/.test(formData.nidNumber)) {
      showToast({ type: 'error', title: 'Invalid NID number', message: 'NID number must contain 8 to 20 digits.' });
      return false;
    }
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;
    setLoading(true);
    try {
      const payload = { ...formData, role: 'employee' };
      if (editingEmp) {
        await api.put(`/employees/${editingEmp.uid}`, payload);
      } else {
        await api.post('/employees', payload);
      }
      await fetchEmployees();
      setIsModalOpen(false);
      setEditingEmp(null);
      setFormData(emptyForm);
      showToast({ type: 'success', title: editingEmp ? 'Employee updated' : 'Employee added', message: `${formData.name} was saved successfully.` });
    } catch (error: any) {
      showToast({ type: 'error', title: 'Could not save employee', message: error.message || 'Please check the employee details and try again.' });
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Remove this employee account? This does not affect administrator accounts.')) return;
    try {
      await api.del(`/employees/${id}`);
      setEmployees(prev => prev.filter(employee => employee.uid !== id));
      showToast({ type: 'success', title: 'Employee removed', message: 'The staff account was removed.' });
    } catch (error: any) {
      showToast({ type: 'error', title: 'Could not remove employee', message: error.message || 'Please try again.' });
    }
  };

  const openDocument = async (employee: Employee, download = false) => {
    try {
      const url = await fetchSecureBlobUrl(withQuery(`/employees/${employee.uid}/nid-document`, {
        download: download ? '1' : undefined,
        v: employee.nidDocument?.key,
      }));
      window.open(url, '_blank', 'noopener,noreferrer');
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error: any) {
      showToast({ type: 'error', title: 'Document failed to load', message: error.message || 'Please try again.' });
    }
  };

  if (!isAdminUser) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] text-center p-8 bg-white rounded-3xl border border-gray-100 shadow-sm">
        <div className="w-20 h-20 bg-red-50 text-red-500 rounded-full flex items-center justify-center mb-6"><Shield size={40} /></div>
        <h3 className="text-2xl font-black text-gray-900 mb-2">Access Restricted</h3>
        <p className="text-gray-500 max-w-sm font-medium">Only shop administrators can manage employee accounts.</p>
      </div>
    );
  }

  if (pageLoading) return <LoadingScreen compact title="Loading employees" message="Fetching staff profiles and document status..." />;

  return (
    <div className="space-y-8 pb-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div><h1 className="text-2xl font-bold text-gray-900 tracking-tight">Employee Management</h1><p className="text-gray-500 font-medium">Manage pharmacy staff profiles, documents, and payroll</p></div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="bg-white p-3 rounded-2xl shadow-sm border border-gray-100 flex items-center gap-4 px-5"><div className="flex flex-col"><span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Total Payroll</span><span className="text-lg font-black text-gray-900">{formatCurrency(totalSalary)}</span></div></div>
          <button onClick={openCreate} className="flex items-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-2xl text-sm font-bold hover:bg-blue-700 transition-all shadow-lg shadow-blue-200 active:scale-[0.98]"><Plus size={18} /> Add Employee</button>
        </div>
      </div>

      <div className="bg-white p-4 rounded-3xl border border-gray-100 shadow-sm shadow-gray-200/50 flex flex-col md:flex-row gap-3">
        <div className="relative group flex-1"><Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-blue-600 transition-colors" size={20} /><input type="text" placeholder="Search by name, employee ID, email, role, or status..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="w-full pl-12 pr-4 py-3 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-600 outline-none transition-all text-gray-900 placeholder-gray-400 font-medium" /></div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as any)} className="px-4 py-3 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-600 outline-none text-sm font-bold text-gray-600">
          <option value="all">All Status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
        <AnimatePresence mode="popLayout">
          {filteredEmployees.map((emp, index) => (
            <motion.div key={emp.uid} layout initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ duration: 0.2, delay: index * 0.03 }} className="bg-white p-8 rounded-[2rem] border border-gray-100 shadow-sm shadow-gray-200/50 group hover:shadow-xl hover:shadow-blue-100/50 transition-all relative overflow-hidden">
              <div className="relative z-10">
                <div className="flex items-center gap-5 mb-6 min-w-0">
                  <div className="w-16 h-16 bg-gradient-to-br from-blue-50 to-indigo-50 rounded-2xl flex items-center justify-center text-blue-600 shadow-inner text-xl font-black shrink-0">{initialsFor(emp.name)}</div>
                  <div className="min-w-0"><h3 className="text-xl font-black text-gray-900 tracking-tight group-hover:text-blue-600 transition-colors truncate">{emp.name}</h3><div className="flex items-center gap-2 mt-1"><span className="px-2 py-0.5 text-[10px] font-bold rounded-full uppercase tracking-widest border bg-gray-50 text-gray-500 border-gray-100">Staff Member</span><span className={cn('px-2 py-0.5 text-[10px] font-bold rounded-full uppercase tracking-widest border', emp.status === 'active' ? 'bg-green-50 text-green-600 border-green-100' : 'bg-slate-50 text-slate-500 border-slate-100')}>{emp.status}</span></div></div>
                </div>
                <div className="space-y-3 mb-6">
                  <div className="flex items-center gap-3 text-gray-600 bg-gray-50 p-3 rounded-xl border border-gray-100/50"><Mail size={16} className="text-blue-500" /><span className="text-sm font-medium truncate">{emp.email}</span></div>
                  <div className="flex items-center gap-3 text-gray-600 bg-gray-50 p-3 rounded-xl border border-gray-100/50"><Briefcase size={16} className="text-blue-500" /><span className="text-sm font-bold">Salary: {formatCurrency(emp.salary || 0)}</span></div>
                </div>
                <div className="flex items-center gap-3 pt-6 border-t border-gray-100">
                  <button disabled={detailLoading} onClick={() => openView(emp)} className="flex-1 flex items-center justify-center gap-2 py-3 bg-gray-50 hover:bg-slate-100 text-gray-600 rounded-xl text-xs font-bold transition-all border border-gray-100 disabled:opacity-50"><Eye size={14} /> View</button>
                  <button disabled={detailLoading} onClick={() => openEdit(emp)} className="flex-1 flex items-center justify-center gap-2 py-3 bg-gray-50 hover:bg-blue-50 text-gray-600 hover:text-blue-600 rounded-xl text-xs font-bold transition-all border border-gray-100 hover:border-blue-100 disabled:opacity-50"><Edit2 size={14} /> Edit</button>
                  <button onClick={() => handleDelete(emp.uid)} className="flex items-center justify-center w-11 h-11 bg-gray-50 hover:bg-rose-50 text-gray-400 hover:text-rose-600 rounded-xl transition-all border border-gray-100 hover:border-rose-100"><Trash2 size={16} /></button>
                </div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
        {filteredEmployees.length === 0 && (
          <div className="col-span-full py-20 text-center bg-white rounded-[2.5rem] border-2 border-dashed border-gray-100"><div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-4 text-gray-300"><Users size={40} /></div><h3 className="text-lg font-bold text-gray-900 mb-1">No staff employees found</h3><p className="text-gray-400 font-medium">Admins are intentionally excluded from this management list.</p></div>
        )}
      </div>

      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsModalOpen(false)} className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" />
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-3xl max-h-[92vh] overflow-hidden relative z-10 border border-white flex flex-col">
              <div className="px-8 py-6 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
                <div><h3 className="text-2xl font-black text-gray-900 tracking-tight">{editingEmp ? 'Edit Employee' : 'Add Employee'}</h3><p className="text-xs font-bold text-gray-400 uppercase tracking-widest mt-1">Staff Profile</p></div>
                <button onClick={() => setIsModalOpen(false)} className="w-10 h-10 flex items-center justify-center text-gray-400 hover:text-gray-900 hover:bg-white rounded-xl transition-all shadow-sm"><X size={20} strokeWidth={2.5} /></button>
              </div>
              <form onSubmit={handleSubmit} className="p-8 space-y-5 overflow-y-auto">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <Input label="Full Name *" value={formData.name} onChange={(value) => setFormData({ ...formData, name: value })} placeholder="Employee name" />
                  <Input label="Email *" type="email" value={formData.email} onChange={(value) => setFormData({ ...formData, email: value })} placeholder="employee@pharmacy.com" />
                  <Input label={`Password ${editingEmp ? '(leave blank to keep)' : '*'}`} type="password" value={formData.password} onChange={(value) => setFormData({ ...formData, password: value })} placeholder="Minimum 6 characters" />
                  <Input label="Phone" type="tel" value={formData.phone} onChange={(value) => setFormData({ ...formData, phone: value })} placeholder="+44 7000 000000" />
                  <div className="space-y-2"><label className="text-[11px] font-bold text-gray-400 uppercase tracking-[0.2em] ml-1">Status</label><select value={formData.status} onChange={(e) => setFormData({ ...formData, status: e.target.value as any })} className="w-full px-5 py-4 bg-gray-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-blue-500 outline-none text-gray-900 font-semibold"><option value="active">Active</option><option value="inactive">Inactive</option></select></div>
                  <Input label="Monthly Salary" type="number" value={String(formData.salary || '')} onChange={(value) => setFormData({ ...formData, salary: parseFloat(value) || 0 })} placeholder="0" />
                  <Input label="NID Number" value={formData.nidNumber} onChange={(value) => setFormData({ ...formData, nidNumber: value.replace(/\D/g, '') })} placeholder="8 to 20 digits" />
                  <div className="space-y-2"><label className="text-[11px] font-bold text-gray-400 uppercase tracking-[0.2em] ml-1">Role</label><input disabled value="Employee / Staff" className="w-full px-5 py-4 bg-gray-50 border-2 border-transparent rounded-2xl text-gray-400 font-semibold cursor-not-allowed" /></div>
                  <div className="space-y-2 md:col-span-2"><label className="text-[11px] font-bold text-gray-400 uppercase tracking-[0.2em] ml-1">Address</label><textarea value={formData.address} onChange={(e) => setFormData({ ...formData, address: e.target.value })} className="w-full px-5 py-4 bg-gray-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all text-gray-900 font-semibold placeholder:text-gray-300 resize-none h-24" placeholder="Employee address" /></div>
                  <FileInput label="Profile Picture" icon={Image} accept="image/jpeg,image/png" selected={formData.profilePicture?.name || editingEmp?.profilePicture?.name} onChange={handleProfilePicture} />
                  <FileInput label="NID Document" icon={FileText} accept="image/jpeg,image/png,application/pdf" selected={formData.nidDocument?.name || editingEmp?.nidDocument?.name} onChange={handleNidDocument} />
                </div>
                <div className="pt-4 flex items-center justify-end gap-3">
                  <button type="button" onClick={() => setIsModalOpen(false)} className="px-6 py-4 text-sm font-bold text-gray-500 hover:bg-gray-50 rounded-2xl transition-all">Cancel</button>
                  <button type="submit" disabled={loading} className="flex items-center gap-2 px-8 py-4 bg-blue-600 text-white text-sm font-bold rounded-2xl hover:bg-blue-700 transition-all shadow-lg shadow-blue-200 disabled:opacity-50 active:scale-[0.98]">{loading ? <Loader2 className="animate-spin" size={20} /> : <>{editingEmp ? 'Save Changes' : 'Add Employee'}<ArrowUpRight size={18} /></>}</button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {viewEmployee && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={closeView} className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" />
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-2xl overflow-hidden relative z-10 border border-white">
              <div className="px-8 py-6 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
                <div className="flex items-center gap-4 min-w-0"><div className="w-14 h-14 bg-blue-600 text-white rounded-2xl flex items-center justify-center font-black overflow-hidden">{viewProfileUrl ? <img src={viewProfileUrl} alt={viewEmployee.name} className="w-full h-full object-cover" /> : initialsFor(viewEmployee.name)}</div><div className="min-w-0"><h3 className="text-2xl font-black text-gray-900 tracking-tight truncate">{viewEmployee.name}</h3><p className="text-xs font-bold text-gray-400 uppercase tracking-widest mt-1 truncate">Employee ID: {viewEmployee.uid}</p></div></div>
                <button onClick={closeView} className="w-10 h-10 flex items-center justify-center text-gray-400 hover:text-gray-900 hover:bg-white rounded-xl transition-all shadow-sm"><X size={20} /></button>
              </div>
              <div className="p-8 grid grid-cols-1 md:grid-cols-2 gap-4">
                <Detail icon={Mail} label="Email" value={viewEmployee.email} />
                <Detail icon={Phone} label="Phone" value={viewEmployee.phone || 'Not provided'} />
                <Detail icon={Shield} label="Role" value="Staff Member" />
                <Detail icon={Briefcase} label="Status" value={viewEmployee.status} />
                <Detail icon={MapPin} label="Address" value={viewEmployee.address || 'Not provided'} wide />
                <Detail icon={FileText} label="NID Number" value={viewEmployee.nidNumber || 'Not provided'} />
                <Detail icon={Image} label="Profile Picture" value={viewEmployee.profilePicture?.name || 'Not uploaded'} />
                <div className="rounded-2xl bg-gray-50 p-4 border border-gray-100">
                  <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2">NID Document</p>
                  {viewEmployee.nidDocument ? (
                    <div className="space-y-3">
                      {viewDocumentUrl && <img src={viewDocumentUrl} alt="NID document preview" className="w-full max-h-40 rounded-xl object-contain bg-white border border-gray-100" />}
                      <div className="flex flex-wrap gap-2">
                        <button onClick={() => openDocument(viewEmployee)} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-black hover:bg-blue-700 transition-all"><Eye size={14} /> View</button>
                        <button onClick={() => openDocument(viewEmployee, true)} className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gray-900 text-white text-xs font-black hover:bg-gray-800 transition-all"><Download size={14} /> Download</button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm font-bold text-gray-700">Not uploaded</p>
                  )}
                </div>
                <Detail icon={Briefcase} label="Salary" value={formatCurrency(viewEmployee.salary || 0)} />
                <Detail icon={Users} label="Created" value={viewEmployee.createdAt ? new Date(viewEmployee.createdAt).toLocaleDateString() : 'N/A'} />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

const Input: React.FC<{ label: string; value: string; onChange: (value: string) => void; placeholder?: string; type?: string }> = ({ label, value, onChange, placeholder, type = 'text' }) => (
  <div className="space-y-2"><label className="text-[11px] font-bold text-gray-400 uppercase tracking-[0.2em] ml-1">{label}</label><input type={type} value={value} onChange={(e) => onChange(e.target.value)} className="w-full px-5 py-4 bg-gray-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all text-gray-900 font-semibold placeholder:text-gray-300" placeholder={placeholder} /></div>
);

const FileInput: React.FC<{ label: string; icon: any; accept: string; selected?: string; onChange: (file?: File) => void }> = ({ label, icon: Icon, accept, selected, onChange }) => (
  <div className="space-y-2"><label className="text-[11px] font-bold text-gray-400 uppercase tracking-[0.2em] ml-1">{label}</label><label className="flex items-center gap-3 px-5 py-4 bg-gray-50 border-2 border-dashed border-gray-200 rounded-2xl hover:bg-white hover:border-blue-200 transition-all cursor-pointer"><Icon size={18} className="text-blue-500" /><span className="text-sm font-bold text-gray-600 truncate">{selected || 'Choose file'}</span><input type="file" accept={accept} className="hidden" onChange={(e) => onChange(e.target.files?.[0])} /></label></div>
);

const Detail: React.FC<{ icon: any; label: string; value: string; wide?: boolean }> = ({ icon: Icon, label, value, wide }) => (
  <div className={cn('rounded-2xl bg-gray-50 p-4 border border-gray-100 min-w-0', wide && 'md:col-span-2')}>
    <div className="flex items-center gap-2 text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2"><Icon size={14} />{label}</div>
    <p className="text-sm font-bold text-gray-800 break-words">{value}</p>
  </div>
);

export default Employees;
