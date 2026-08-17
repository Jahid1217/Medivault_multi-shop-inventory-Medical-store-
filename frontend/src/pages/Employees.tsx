import React, { useEffect, useState } from 'react';
import { useAuth } from '../components/AuthContext';
import { api } from '../lib/apiClient';
import { 
  Search, Plus, UserCircle, Mail, Shield, Edit2, Trash2, 
  Briefcase, X, Loader2, ArrowUpRight, Users
} from 'lucide-react';
import { formatCurrency, cn } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import { useToast } from '../components/ToastContext';
import LoadingScreen from '../components/LoadingScreen';

interface Employee {
  uid: string; email: string; name: string; role: 'admin' | 'employee'; shopId: string; salary: number; createdAt: string;
}

const Employees: React.FC = () => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEmp, setEditingEmp] = useState<Employee | null>(null);
  const [loading, setLoading] = useState(false);
  const [pageLoading, setPageLoading] = useState(true);
  const isAdminUser = user?.role === 'admin';

  const [formData, setFormData] = useState({ name: '', email: '', password: '', role: 'employee' as 'admin' | 'employee', salary: 0 });

  const fetchEmployees = async () => {
    try { const data = await api.get<Employee[]>('/employees'); setEmployees(data); }
    catch { showToast({ type: 'error', title: 'Employees could not load', message: 'Please refresh the page or try again shortly.' }); }
    finally { setPageLoading(false); }
  };

  useEffect(() => { fetchEmployees(); }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (editingEmp) {
        await api.put(`/employees/${editingEmp.uid}`, formData);
      } else {
        await api.post('/employees', formData);
      }
      await fetchEmployees();
      setIsModalOpen(false);
      setEditingEmp(null);
      setFormData({ name: '', email: '', password: '', role: 'employee', salary: 0 });
      showToast({ type: 'success', title: editingEmp ? 'Employee updated' : 'Employee added', message: `${formData.name} was saved successfully.` });
    } catch (error: any) {
      showToast({ type: 'error', title: 'Could not save employee', message: error.message || 'Please check the employee details and try again.' });
    } finally { setLoading(false); }
  };

  const handleDelete = async (id: string) => {
    if (confirm('Are you sure you want to remove this employee?')) {
      try { await api.del(`/employees/${id}`); setEmployees(prev => prev.filter(e => e.uid !== id)); showToast({ type: 'success', title: 'Employee removed', message: 'The employee account was removed.' }); } catch (error: any) { showToast({ type: 'error', title: 'Could not remove employee', message: error.message || 'Please try again.' }); }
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

  const filteredEmployees = employees.filter(e => e.name.toLowerCase().includes(searchTerm.toLowerCase()) || e.email.toLowerCase().includes(searchTerm.toLowerCase()));
  const totalSalary = employees.reduce((sum, e) => sum + (e.salary || 0), 0);

  if (pageLoading) {
    return <LoadingScreen compact title="Loading employees" message="Fetching team members and payroll details..." />;
  }

  return (
    <div className="space-y-8 pb-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div><h1 className="text-2xl font-bold text-gray-900 tracking-tight">Employee Management</h1><p className="text-gray-500 font-medium">Manage your pharmacy team, roles, and salaries</p></div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="bg-white p-3 rounded-2xl shadow-sm border border-gray-100 flex items-center gap-4 px-5"><div className="flex flex-col"><span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Total Payroll</span><span className="text-lg font-black text-gray-900">{formatCurrency(totalSalary)}</span></div></div>
          <button onClick={() => { setEditingEmp(null); setFormData({ name: '', email: '', password: '', role: 'employee', salary: 0 }); setIsModalOpen(true); }} className="flex items-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-2xl text-sm font-bold hover:bg-blue-700 transition-all shadow-lg shadow-blue-200 active:scale-[0.98]"><Plus size={18} /> Add Employee</button>
        </div>
      </div>

      <div className="bg-white p-4 rounded-3xl border border-gray-100 shadow-sm shadow-gray-200/50">
        <div className="relative group"><Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-blue-600 transition-colors" size={20} /><input type="text" placeholder="Search employees by name or email..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="w-full pl-12 pr-4 py-3 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-600 outline-none transition-all text-gray-900 placeholder-gray-400 font-medium" /></div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <AnimatePresence mode="popLayout">
          {filteredEmployees.map((emp, index) => (
            <motion.div key={emp.uid} layout initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ duration: 0.2, delay: index * 0.05 }} className="bg-white p-8 rounded-[2rem] border border-gray-100 shadow-sm shadow-gray-200/50 group hover:shadow-xl hover:shadow-blue-100/50 transition-all relative overflow-hidden">
              <div className="absolute -top-10 -right-10 w-32 h-32 bg-blue-50 rounded-full opacity-0 group-hover:opacity-100 transition-all duration-500 blur-2xl" />
              <div className="relative z-10">
                <div className="flex items-center gap-5 mb-6">
                  <div className="w-16 h-16 bg-gradient-to-br from-blue-50 to-indigo-50 rounded-2xl flex items-center justify-center text-blue-600 shadow-inner text-2xl font-black group-hover:rotate-3 transition-transform">{emp.name.charAt(0)}</div>
                  <div><h3 className="text-xl font-black text-gray-900 tracking-tight group-hover:text-blue-600 transition-colors">{emp.name}</h3><div className="flex items-center gap-2 mt-1"><span className={cn("px-2 py-0.5 text-[10px] font-bold rounded-full uppercase tracking-widest border", emp.role === 'admin' ? "bg-blue-50 text-blue-600 border-blue-100" : "bg-gray-50 text-gray-500 border-gray-100")}>{emp.role === 'admin' ? 'Administrator' : 'Staff Member'}</span></div></div>
                </div>
                <div className="space-y-3 mb-6">
                  <div className="flex items-center gap-3 text-gray-600 bg-gray-50 p-3 rounded-xl border border-gray-100/50"><Mail size={16} className="text-blue-500" /><span className="text-sm font-medium truncate">{emp.email}</span></div>
                  <div className="flex items-center gap-3 text-gray-600 bg-gray-50 p-3 rounded-xl border border-gray-100/50"><Briefcase size={16} className="text-blue-500" /><span className="text-sm font-bold">Salary: {formatCurrency(emp.salary || 0)}</span></div>
                </div>
                <div className="flex items-center gap-3 pt-6 border-t border-gray-100">
                  <button onClick={() => { setEditingEmp(emp); setFormData({ name: emp.name, email: emp.email, password: '', role: emp.role, salary: emp.salary || 0 }); setIsModalOpen(true); }} className="flex-1 flex items-center justify-center gap-2 py-3 bg-gray-50 hover:bg-blue-50 text-gray-600 hover:text-blue-600 rounded-xl text-xs font-bold transition-all border border-gray-100 hover:border-blue-100"><Edit2 size={14} /> Edit</button>
                  {emp.uid !== user?.id && (<button onClick={() => handleDelete(emp.uid)} className="flex items-center justify-center w-11 h-11 bg-gray-50 hover:bg-rose-50 text-gray-400 hover:text-rose-600 rounded-xl transition-all border border-gray-100 hover:border-rose-100"><Trash2 size={16} /></button>)}
                </div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
        {filteredEmployees.length === 0 && (
          <div className="col-span-full py-20 text-center bg-white rounded-[2.5rem] border-2 border-dashed border-gray-100"><div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-4 text-gray-300"><Users size={40} /></div><h3 className="text-lg font-bold text-gray-900 mb-1">No employees found</h3><p className="text-gray-400 font-medium">Try adjusting your search or add a new employee.</p></div>
        )}
      </div>

      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsModalOpen(false)} className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" />
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-lg overflow-hidden relative z-10 border border-white">
              <div className="px-8 py-6 border-b border-gray-100 flex items-center justify-between bg-gray-50/50">
                <div><h3 className="text-2xl font-black text-gray-900 tracking-tight">{editingEmp ? 'Edit Employee' : 'Add Employee'}</h3><p className="text-xs font-bold text-gray-400 uppercase tracking-widest mt-1">Team Management</p></div>
                <button onClick={() => setIsModalOpen(false)} className="w-10 h-10 flex items-center justify-center text-gray-400 hover:text-gray-900 hover:bg-white rounded-xl transition-all shadow-sm"><X size={20} strokeWidth={2.5} /></button>
              </div>
              <form onSubmit={handleSubmit} className="p-8 space-y-5">
                <div className="space-y-2"><label className="text-[11px] font-bold text-gray-400 uppercase tracking-[0.2em] ml-1">Full Name *</label><input required type="text" value={formData.name} onChange={(e) => setFormData({...formData, name: e.target.value})} className="w-full px-5 py-4 bg-gray-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all text-gray-900 font-semibold placeholder:text-gray-300" placeholder="Employee name" /></div>
                <div className="space-y-2"><label className="text-[11px] font-bold text-gray-400 uppercase tracking-[0.2em] ml-1">Email *</label><input required type="email" value={formData.email} onChange={(e) => setFormData({...formData, email: e.target.value})} className="w-full px-5 py-4 bg-gray-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all text-gray-900 font-semibold placeholder:text-gray-300" placeholder="employee@pharmacy.com" /></div>
                <div className="space-y-2"><label className="text-[11px] font-bold text-gray-400 uppercase tracking-[0.2em] ml-1">Password {editingEmp ? '(leave blank to keep)' : '*'}</label><input type="password" required={!editingEmp} value={formData.password} onChange={(e) => setFormData({...formData, password: e.target.value})} className="w-full px-5 py-4 bg-gray-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all text-gray-900 font-semibold placeholder:text-gray-300" placeholder="••••••••" minLength={6} /></div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2"><label className="text-[11px] font-bold text-gray-400 uppercase tracking-[0.2em] ml-1">Role</label><select value={formData.role} onChange={(e) => setFormData({...formData, role: e.target.value as any})} className="w-full px-5 py-4 bg-gray-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-blue-500 outline-none text-gray-900 font-semibold"><option value="employee">Employee</option><option value="admin">Admin</option></select></div>
                  <div className="space-y-2"><label className="text-[11px] font-bold text-gray-400 uppercase tracking-[0.2em] ml-1">Monthly Salary (৳)</label><input type="number" value={formData.salary || ''} onChange={(e) => setFormData({...formData, salary: parseFloat(e.target.value) || 0})} className="w-full px-5 py-4 bg-gray-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all text-gray-900 font-black placeholder:text-gray-300" placeholder="0" /></div>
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
    </div>
  );
};

export default Employees;
