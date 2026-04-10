import React, { useEffect, useState } from 'react';
import { collection, query, where, onSnapshot, addDoc, updateDoc, doc, deleteDoc, setDoc, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../components/AuthContext';
import { UserProfile } from '../types';
import { 
  Search, 
  Plus, 
  UserCircle, 
  Mail, 
  Shield, 
  Edit2, 
  Trash2, 
  TrendingUp,
  DollarSign,
  Briefcase,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowUpRight,
  Users
} from 'lucide-react';
import { formatCurrency, cn, handleFirestoreError, OperationType } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';

const Employees: React.FC = () => {
  const { shop, profile } = useAuth();
  const [employees, setEmployees] = useState<UserProfile[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEmp, setEditingEmp] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const isAdminUser = profile?.role === 'admin';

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

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    role: 'employee' as 'admin' | 'employee',
    salary: 0
  });

  useEffect(() => {
    if (!shop?.id) return;
    const q = query(collection(db, 'users'), where('shopId', '==', shop.id));
    const unsub = onSnapshot(q, (snapshot) => {
      setEmployees(snapshot.docs.map(doc => ({ uid: doc.id, ...doc.data() } as UserProfile)));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'users');
    });
    return unsub;
  }, [shop?.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shop?.id) return;
    setLoading(true);
    try {
      if (editingEmp) {
        await updateDoc(doc(db, 'users', editingEmp.uid), {
          name: formData.name,
          email: formData.email,
          role: formData.role,
          salary: formData.salary,
          password: formData.password || editingEmp.password // Update password if provided
        });
        await logAction('UPDATE_EMPLOYEE', `Updated employee: ${formData.name} (${formData.role})`);
      } else {
        // Check if email already exists
        const q = query(collection(db, 'users'), where('email', '==', formData.email));
        const snapshot = await getDocs(q);
        if (!snapshot.empty) {
          throw new Error("An account with this email already exists.");
        }

        // Create user profile in Firestore directly (No Firebase Auth)
        const newUserRef = doc(collection(db, 'users'));
        await setDoc(newUserRef, {
          uid: newUserRef.id,
          name: formData.name,
          email: formData.email,
          password: formData.password,
          role: formData.role,
          salary: formData.salary,
          shopId: shop.id,
          createdAt: new Date().toISOString()
        });

        await logAction('ADD_EMPLOYEE', `Added new employee: ${formData.name} (${formData.role})`);
      }
      setIsModalOpen(false);
      setEditingEmp(null);
      setFormData({ name: '', email: '', password: '', role: 'employee', salary: 0 });
    } catch (error: any) {
      console.error("Error saving employee:", error);
      alert(error.message || "Error saving employee");
    } finally {
      setLoading(false);
    }
  };

  if (profile?.role !== 'admin') {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] text-center p-8 bg-white rounded-3xl border border-gray-100 shadow-sm">
        <div className="w-20 h-20 bg-red-50 text-red-500 rounded-full flex items-center justify-center mb-6">
          <Shield size={40} />
        </div>
        <h3 className="text-2xl font-black text-gray-900 mb-2">Access Restricted</h3>
        <p className="text-gray-500 max-w-sm font-medium">Only shop administrators can manage employee records and performance data.</p>
      </div>
    );
  }

  const filteredEmployees = employees.filter(e => 
    e.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    e.email.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-8 pb-8">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Team Management</h1>
          <p className="text-gray-500 font-medium">Manage your pharmacy staff and their access levels</p>
        </div>
        <button 
          onClick={() => {
            setEditingEmp(null);
            setFormData({ name: '', email: '', password: '', role: 'employee', salary: 0 });
            setIsModalOpen(true);
          }}
          className="flex items-center gap-2 px-6 py-2.5 bg-blue-600 text-white rounded-2xl text-sm font-bold hover:bg-blue-700 transition-all shadow-lg shadow-blue-200 active:scale-[0.98]"
        >
          <Plus size={20} />
          Add Member
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white p-6 rounded-[2rem] border border-gray-100 shadow-sm shadow-gray-200/50"
        >
          <div className="flex items-center justify-between mb-4">
            <div className="p-3 bg-blue-50 text-blue-600 rounded-2xl border border-blue-100">
              <Users size={24} />
            </div>
            <div className="flex items-center gap-1 text-green-600 bg-green-50 px-2 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider">
              <ArrowUpRight size={12} />
              <span>Active</span>
            </div>
          </div>
          <h4 className="text-xs font-bold text-gray-400 uppercase tracking-[0.2em] mb-1">Total Staff</h4>
          <p className="text-3xl font-black text-gray-900 tracking-tighter">{employees.length}</p>
          <p className="text-xs text-gray-400 font-medium mt-2">Active pharmacy personnel</p>
        </motion.div>

        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-white p-6 rounded-[2rem] border border-gray-100 shadow-sm shadow-gray-200/50"
        >
          <div className="flex items-center justify-between mb-4">
            <div className="p-3 bg-green-50 text-green-600 rounded-2xl border border-green-100">
              <DollarSign size={24} />
            </div>
            <div className="flex items-center gap-1 text-green-600 bg-green-50 px-2 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider">
              <ArrowUpRight size={12} />
              <span>Payroll</span>
            </div>
          </div>
          <h4 className="text-xs font-bold text-gray-400 uppercase tracking-[0.2em] mb-1">Monthly Payroll</h4>
          <p className="text-3xl font-black text-gray-900 tracking-tighter">
            {formatCurrency(employees.reduce((acc, curr) => acc + (curr.salary || 0), 0))}
          </p>
          <p className="text-xs text-gray-400 font-medium mt-2">Total monthly compensation</p>
        </motion.div>

        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="bg-white p-6 rounded-[2rem] border border-gray-100 shadow-sm shadow-gray-200/50"
        >
          <div className="flex items-center justify-between mb-4">
            <div className="p-3 bg-purple-50 text-purple-600 rounded-2xl border border-purple-100">
              <Shield size={24} />
            </div>
            <div className="flex items-center gap-1 text-purple-600 bg-purple-50 px-2 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider">
              <ArrowUpRight size={12} />
              <span>Admins</span>
            </div>
          </div>
          <h4 className="text-xs font-bold text-gray-400 uppercase tracking-[0.2em] mb-1">Administrators</h4>
          <p className="text-3xl font-black text-gray-900 tracking-tighter">
            {employees.filter(e => e.role === 'admin').length}
          </p>
          <p className="text-xs text-gray-400 font-medium mt-2">Users with full system access</p>
        </motion.div>
      </div>

      {/* Search Bar */}
      <div className="bg-white p-4 rounded-3xl border border-gray-100 shadow-sm shadow-gray-200/50">
        <div className="relative group">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-blue-600 transition-colors" size={20} />
          <input
            type="text"
            placeholder="Search team members by name or email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-12 pr-4 py-3 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-600 outline-none transition-all text-gray-900 placeholder-gray-400 font-medium"
          />
        </div>
      </div>

      {/* Employees Table */}
      <div className="bg-white rounded-[2.5rem] border border-gray-100 shadow-sm shadow-gray-200/50 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-gray-50/50 text-[10px] font-bold text-gray-400 uppercase tracking-[0.2em]">
                <th className="px-8 py-5">Employee Details</th>
                <th className="px-8 py-5">Role & Access</th>
                <th className="px-8 py-5">Compensation</th>
                <th className="px-8 py-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              <AnimatePresence mode="popLayout">
                {filteredEmployees.map((emp) => (
                  <motion.tr 
                    layout
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    key={emp.uid} 
                    className="hover:bg-gray-50/50 transition-colors group"
                  >
                    <td className="px-8 py-6">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-blue-600 rounded-2xl flex items-center justify-center text-white font-black text-lg shadow-lg shadow-blue-100">
                          {emp.name.charAt(0)}
                        </div>
                        <div>
                          <p className="text-sm font-black text-gray-900 tracking-tight">{emp.name}</p>
                          <p className="text-xs text-gray-400 font-medium">{emp.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-8 py-6">
                      <span className={cn(
                        "inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-bold rounded-xl uppercase tracking-wider",
                        emp.role === 'admin' 
                          ? "bg-purple-50 text-purple-600 border border-purple-100" 
                          : "bg-blue-50 text-blue-600 border border-blue-100"
                      )}>
                        {emp.role === 'admin' ? <Shield size={12} /> : <UserCircle size={12} />}
                        {emp.role}
                      </span>
                    </td>
                    <td className="px-8 py-6">
                      <div className="flex flex-col">
                        <span className="text-sm font-black text-gray-900">
                          {emp.salary ? formatCurrency(emp.salary) : '—'}
                        </span>
                        <span className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">Monthly Salary</span>
                      </div>
                    </td>
                    <td className="px-8 py-6 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button 
                          onClick={() => {
                            setEditingEmp(emp);
                            setFormData({
                              name: emp.name,
                              email: emp.email,
                              password: emp.password || '',
                              role: emp.role,
                              salary: emp.salary || 0
                            });
                            setIsModalOpen(true);
                          }}
                          className="p-2.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-all"
                        >
                          <Edit2 size={18} />
                        </button>
                        {emp.uid !== profile?.uid && (
                          <button 
                            onClick={async () => {
                              if (window.confirm('Are you sure you want to remove this employee? This action cannot be undone.')) {
                                await deleteDoc(doc(db, 'users', emp.uid));
                                await logAction('DELETE_EMPLOYEE', `Removed employee: ${emp.name}`);
                              }
                            }}
                            className="p-2.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all"
                          >
                            <Trash2 size={18} />
                          </button>
                        )}
                      </div>
                    </td>
                  </motion.tr>
                ))}
              </AnimatePresence>
              {filteredEmployees.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-8 py-20 text-center">
                    <div className="flex flex-col items-center">
                      <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center text-gray-200 mb-4">
                        <Users size={40} />
                      </div>
                      <p className="text-sm text-gray-400 font-bold uppercase tracking-widest">No team members found</p>
                      <p className="text-xs text-gray-400 mt-1">Try adjusting your search terms</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsModalOpen(false)}
              className="absolute inset-0 bg-gray-900/60 backdrop-blur-md"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-lg overflow-hidden border border-white/20 relative z-10"
            >
              <div className="px-8 py-6 border-b border-gray-50 flex items-center justify-between bg-gray-50/30">
                <div>
                  <h3 className="text-2xl font-black text-gray-900 tracking-tight">
                    {editingEmp ? 'Edit Profile' : 'New Member'}
                  </h3>
                  <p className="text-sm text-gray-500 font-medium">Configure account details and access.</p>
                </div>
                <button 
                  onClick={() => setIsModalOpen(false)} 
                  className="w-10 h-10 flex items-center justify-center text-gray-400 hover:text-gray-900 hover:bg-gray-100 rounded-2xl transition-all"
                >
                  <X size={24} />
                </button>
              </div>
              
              <form onSubmit={handleSubmit} className="p-8 space-y-6">
                {!editingEmp && (
                  <div className="bg-blue-50/50 border border-blue-100 rounded-2xl p-4 flex gap-3">
                    <div className="text-blue-500 mt-0.5">
                      <AlertCircle size={18} />
                    </div>
                    <p className="text-xs text-blue-700 font-medium leading-relaxed">
                      Account credentials will be active immediately. The employee can log in using the email and password provided below.
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-gray-400 uppercase tracking-widest ml-1">Full Name</label>
                    <input
                      required
                      type="text"
                      value={formData.name}
                      onChange={(e) => setFormData({...formData, name: e.target.value})}
                      className="w-full px-4 py-3 bg-gray-50 border-none rounded-2xl focus:bg-white focus:ring-2 focus:ring-blue-600 outline-none transition-all font-medium text-sm"
                      placeholder="e.g. John Doe"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-gray-400 uppercase tracking-widest ml-1">Role</label>
                    <select
                      value={formData.role}
                      onChange={(e) => setFormData({...formData, role: e.target.value as any})}
                      className="w-full px-4 py-3 bg-gray-50 border-none rounded-2xl focus:bg-white focus:ring-2 focus:ring-blue-600 outline-none transition-all font-bold text-sm appearance-none cursor-pointer"
                    >
                      <option value="employee">Staff Member</option>
                      <option value="admin">Administrator</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-gray-400 uppercase tracking-widest ml-1">Email Address</label>
                  <div className="relative">
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                    <input
                      required
                      type="email"
                      value={formData.email}
                      onChange={(e) => setFormData({...formData, email: e.target.value})}
                      className="w-full pl-12 pr-4 py-3 bg-gray-50 border-none rounded-2xl focus:bg-white focus:ring-2 focus:ring-blue-600 outline-none transition-all font-medium text-sm"
                      placeholder="name@pharmacy.com"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-gray-400 uppercase tracking-widest ml-1">
                      {editingEmp ? 'Change Password' : 'Password'}
                    </label>
                    <input
                      required={!editingEmp}
                      type="password"
                      value={formData.password}
                      onChange={(e) => setFormData({...formData, password: e.target.value})}
                      className="w-full px-4 py-3 bg-gray-50 border-none rounded-2xl focus:bg-white focus:ring-2 focus:ring-blue-600 outline-none transition-all font-medium text-sm"
                      placeholder={editingEmp ? "Leave blank to keep current" : "Min. 6 characters"}
                      minLength={6}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-gray-400 uppercase tracking-widest ml-1">Monthly Salary</label>
                    <div className="relative">
                      <DollarSign className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                      <input
                        type="number"
                        value={formData.salary || ''}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value);
                          setFormData({...formData, salary: isNaN(val) ? 0 : val});
                        }}
                        className="w-full pl-12 pr-4 py-3 bg-gray-50 border-none rounded-2xl focus:bg-white focus:ring-2 focus:ring-blue-600 outline-none transition-all font-bold text-sm"
                        placeholder="0.00"
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-6 flex items-center gap-4">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="flex-1 py-4 px-4 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-2xl font-bold transition-all active:scale-[0.98]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-[2] py-4 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-2xl font-bold shadow-lg shadow-blue-200 transition-all active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {loading ? (
                      <Loader2 className="animate-spin" size={20} />
                    ) : (
                      <>
                        <CheckCircle2 size={20} />
                        {editingEmp ? 'Update Profile' : 'Create Account'}
                      </>
                    )}
                  </button>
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
