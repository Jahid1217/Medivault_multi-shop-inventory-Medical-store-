import React, { useEffect, useState } from 'react';
import { collection, query, where, onSnapshot, addDoc, updateDoc, doc, deleteDoc, orderBy, limit } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../components/AuthContext';
import { Customer, Sale, Medicine } from '../types';
import { 
  Search, 
  Plus, 
  User, 
  Phone, 
  MapPin, 
  Edit2, 
  Trash2, 
  History,
  X,
  Loader2,
  UserPlus,
  ArrowUpRight,
  MoreHorizontal,
  ClipboardList,
  Calendar,
  Package,
  CheckCircle2
} from 'lucide-react';
import { cn, formatCurrency, handleFirestoreError, OperationType } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import { format } from 'date-fns';

const Customers: React.FC = () => {
  const { shop } = useAuth();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [loading, setLoading] = useState(false);
  const [historyCustomer, setHistoryCustomer] = useState<Customer | null>(null);
  const [customerSales, setCustomerSales] = useState<Sale[]>([]);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [newRecurringMed, setNewRecurringMed] = useState('');

  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    address: '',
    recurringMedicines: [] as string[]
  });

  useEffect(() => {
    if (!shop?.id) return;
    const q = query(collection(db, 'medicines'), where('shopId', '==', shop.id));
    const unsub = onSnapshot(q, (snapshot) => {
      setMedicines(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Medicine)));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'medicines');
    });
    return unsub;
  }, [shop?.id]);

  useEffect(() => {
    if (!shop?.id) return;
    const q = query(collection(db, 'customers'), where('shopId', '==', shop.id));
    const unsub = onSnapshot(q, (snapshot) => {
      setCustomers(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Customer)));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'customers');
    });
    return unsub;
  }, [shop?.id]);

  useEffect(() => {
    if (!historyCustomer || !shop?.id) {
      setCustomerSales([]);
      return;
    }

    const q = query(
      collection(db, 'sales'),
      where('shopId', '==', shop.id),
      where('customerPhone', '==', historyCustomer.phone),
      limit(50)
    );

    const unsub = onSnapshot(q, (snapshot) => {
      const salesData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Sale));
      // Sort in memory to avoid index requirement for simple queries
      salesData.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setCustomerSales(salesData);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'sales');
    });

    return unsub;
  }, [historyCustomer, shop?.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shop?.id) return;
    setLoading(true);
    try {
      if (editingCustomer) {
        await updateDoc(doc(db, 'customers', editingCustomer.id), formData);
      } else {
        await addDoc(collection(db, 'customers'), {
          ...formData,
          shopId: shop.id,
          createdAt: new Date().toISOString()
        });
      }
      setIsModalOpen(false);
      setEditingCustomer(null);
      setFormData({ name: '', phone: '', address: '', recurringMedicines: [] });
    } catch (error) {
      console.error("Error saving customer:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (confirm('Are you sure you want to delete this customer?')) {
      try {
        await deleteDoc(doc(db, 'customers', id));
      } catch (error) {
        console.error("Error deleting customer:", error);
      }
    }
  };

  const filteredCustomers = customers.filter(c => 
    c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    c.phone.includes(searchTerm)
  );

  return (
    <div className="space-y-8 font-sans selection:bg-blue-100 selection:text-blue-900">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
        <motion.div 
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
        >
          <h1 className="text-4xl font-black text-slate-900 tracking-tight mb-2">Customer Base</h1>
          <p className="text-slate-500 font-medium max-w-md">
            Manage your loyal customers, track their history, and provide personalized care.
          </p>
        </motion.div>

        <motion.div 
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          className="flex items-center gap-3"
        >
          <div className="bg-white p-2 rounded-2xl shadow-sm border border-slate-200 flex items-center gap-4 px-6">
            <div className="flex flex-col">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Total Clients</span>
              <span className="text-xl font-black text-slate-900">{customers.length}</span>
            </div>
            <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center text-blue-600">
              <UserPlus size={20} />
            </div>
          </div>
          <button 
            onClick={() => {
              setEditingCustomer(null);
              setFormData({ name: '', phone: '', address: '', recurringMedicines: [] });
              setIsModalOpen(true);
            }}
            className="flex items-center gap-2 px-6 py-4 bg-blue-600 text-white rounded-2xl text-sm font-bold hover:bg-blue-700 transition-all shadow-lg shadow-blue-200 active:scale-[0.98]"
          >
            <Plus size={20} strokeWidth={2.5} />
            Add New Client
          </button>
        </motion.div>
      </div>

      {/* Search & Filter */}
      <motion.div 
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
        className="relative group"
      >
        <div className="absolute inset-y-0 left-0 pl-5 flex items-center pointer-events-none text-slate-400 group-focus-within:text-blue-600 transition-colors">
          <Search size={20} strokeWidth={1.5} />
        </div>
        <input
          type="text"
          placeholder="Search by name, phone number, or address..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full pl-14 pr-6 py-4.5 bg-white border-2 border-slate-100 rounded-3xl focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all text-slate-900 font-semibold placeholder:text-slate-300 shadow-sm"
        />
      </motion.div>

      {/* Grid Section */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <AnimatePresence mode="popLayout">
          {filteredCustomers.map((customer, index) => (
            <motion.div 
              key={customer.id}
              layout
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ duration: 0.2, delay: index * 0.05 }}
              className="bg-white p-8 rounded-[2rem] border border-slate-100 shadow-[0_10px_30px_rgba(0,0,0,0.02)] hover:shadow-[0_20px_40px_rgba(0,0,0,0.05)] transition-all group relative overflow-hidden"
            >
              <div className="absolute top-0 right-0 p-4">
                <button className="text-slate-300 hover:text-slate-600 transition-colors">
                  <MoreHorizontal size={20} />
                </button>
              </div>

              <div className="flex items-center gap-5 mb-6">
                <div className="w-16 h-16 bg-gradient-to-br from-blue-50 to-indigo-50 rounded-2xl flex items-center justify-center text-blue-600 shadow-inner group-hover:rotate-3 transition-transform">
                  <User size={32} strokeWidth={1.5} />
                </div>
                <div>
                  <h3 className="text-xl font-black text-slate-900 tracking-tight group-hover:text-blue-600 transition-colors">{customer.name}</h3>
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-400 uppercase tracking-widest mt-1">
                    <span className="w-1.5 h-1.5 bg-green-500 rounded-full" />
                    Active Client
                  </div>
                </div>
              </div>

              <div className="space-y-4 mb-8">
                <div className="flex items-center gap-3 text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100/50">
                  <Phone size={16} className="text-blue-500" />
                  <span className="text-sm font-bold">{customer.phone}</span>
                </div>
                <div className="flex items-start gap-3 text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100/50">
                  <MapPin size={16} className="text-blue-500 mt-0.5" />
                  <span className="text-sm font-medium leading-relaxed">{customer.address || 'No address provided'}</span>
                </div>
                {customer.recurringMedicines && customer.recurringMedicines.length > 0 && (
                  <div className="flex flex-col gap-2 p-3 rounded-xl bg-blue-50/30 border border-blue-100/50">
                    <div className="flex items-center gap-2 text-[10px] font-bold text-blue-600 uppercase tracking-widest">
                      <Package size={12} />
                      Monthly Medicines
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {customer.recurringMedicines.map(med => (
                        <span key={med} className="px-2 py-0.5 bg-white text-[10px] font-bold text-slate-600 rounded-md border border-slate-100">
                          {med}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3 pt-6 border-t border-slate-100">
                <button 
                  onClick={() => {
                    setEditingCustomer(customer);
                    setFormData({
                      name: customer.name,
                      phone: customer.phone,
                      address: customer.address || '',
                      recurringMedicines: customer.recurringMedicines || []
                    });
                    setIsModalOpen(true);
                  }}
                  className="flex-1 flex items-center justify-center gap-2 py-3 bg-slate-50 hover:bg-blue-50 text-slate-600 hover:text-blue-600 rounded-xl text-xs font-bold transition-all border border-slate-100 hover:border-blue-100"
                >
                  <Edit2 size={14} />
                  Edit Profile
                </button>
                <button 
                  onClick={() => handleDelete(customer.id)}
                  className="flex items-center justify-center w-11 h-11 bg-slate-50 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded-xl transition-all border border-slate-100 hover:border-rose-100"
                >
                  <Trash2 size={16} />
                </button>
              </div>

              <div className="mt-4 flex items-center justify-between text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                <div className="flex items-center gap-1.5">
                  <History size={12} />
                  <span>Last Visit: {customer.createdAt ? format(new Date(customer.createdAt), 'MMM dd') : 'N/A'}</span>
                </div>
                <button 
                  onClick={() => setHistoryCustomer(customer)}
                  className="text-blue-600 hover:text-blue-700 flex items-center gap-1 group/btn"
                >
                  History
                  <ArrowUpRight size={12} className="group-hover/btn:translate-x-0.5 group-hover/btn:-translate-y-0.5 transition-transform" />
                </button>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>

        {filteredCustomers.length === 0 && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="col-span-full py-20 text-center bg-white rounded-[2.5rem] border-2 border-dashed border-slate-100"
          >
            <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4 text-slate-300">
              <User size={40} />
            </div>
            <h3 className="text-lg font-bold text-slate-900 mb-1">No customers found</h3>
            <p className="text-slate-400 font-medium">Try adjusting your search or add a new client.</p>
          </motion.div>
        )}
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
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-lg overflow-hidden relative z-10 border border-white"
            >
              <div className="px-8 py-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div>
                  <h3 className="text-2xl font-black text-slate-900 tracking-tight">
                    {editingCustomer ? 'Edit Client' : 'New Client'}
                  </h3>
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mt-1">Customer Information</p>
                </div>
                <button 
                  onClick={() => setIsModalOpen(false)} 
                  className="w-10 h-10 flex items-center justify-center text-slate-400 hover:text-slate-900 hover:bg-white rounded-xl transition-all shadow-sm"
                >
                  <X size={20} strokeWidth={2.5} />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-8 space-y-6">
                <div className="grid grid-cols-1 gap-6">
                  <div className="space-y-2">
                    <label className="text-[11px] font-bold text-slate-400 uppercase tracking-[0.2em] ml-1">Full Name *</label>
                    <div className="relative group">
                      <div className="absolute inset-y-0 left-0 pl-5 flex items-center pointer-events-none text-slate-400 group-focus-within:text-blue-600 transition-colors">
                        <User size={18} />
                      </div>
                      <input
                        required
                        type="text"
                        value={formData.name}
                        onChange={(e) => setFormData({...formData, name: e.target.value})}
                        className="w-full pl-12 pr-5 py-4 bg-slate-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all text-slate-900 font-semibold placeholder:text-slate-300"
                        placeholder="e.g. Jane Smith"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-[11px] font-bold text-slate-400 uppercase tracking-[0.2em] ml-1">Phone Number *</label>
                    <div className="relative group">
                      <div className="absolute inset-y-0 left-0 pl-5 flex items-center pointer-events-none text-slate-400 group-focus-within:text-blue-600 transition-colors">
                        <Phone size={18} />
                      </div>
                      <input
                        required
                        type="tel"
                        value={formData.phone}
                        onChange={(e) => setFormData({...formData, phone: e.target.value})}
                        className="w-full pl-12 pr-5 py-4 bg-slate-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all text-slate-900 font-semibold placeholder:text-slate-300"
                        placeholder="e.g. +1 234 567 890"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-[11px] font-bold text-slate-400 uppercase tracking-[0.2em] ml-1">Physical Address</label>
                    <div className="relative group">
                      <div className="absolute top-4 left-5 text-slate-400 group-focus-within:text-blue-600 transition-colors">
                        <MapPin size={18} />
                      </div>
                      <textarea
                        value={formData.address}
                        onChange={(e) => setFormData({...formData, address: e.target.value})}
                        className="w-full pl-12 pr-5 py-4 bg-slate-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all text-slate-900 font-semibold placeholder:text-slate-300 h-24 resize-none"
                        placeholder="Detailed address for records..."
                      />
                    </div>
                  </div>

                  <div className="space-y-4">
                    <label className="text-[11px] font-bold text-slate-400 uppercase tracking-[0.2em] ml-1">Monthly Fixed Medicines</label>
                    <div className="flex gap-2">
                      <select
                        value={newRecurringMed}
                        onChange={(e) => setNewRecurringMed(e.target.value)}
                        className="flex-1 px-4 py-3 bg-slate-50 border-2 border-transparent rounded-xl focus:bg-white focus:border-blue-500 outline-none text-sm font-semibold"
                      >
                        <option value="">Select Medicine</option>
                        {medicines.map(m => (
                          <option key={m.id} value={m.name}>{m.name}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => {
                          if (newRecurringMed && !formData.recurringMedicines.includes(newRecurringMed)) {
                            setFormData({
                              ...formData,
                              recurringMedicines: [...formData.recurringMedicines, newRecurringMed]
                            });
                            setNewRecurringMed('');
                          }
                        }}
                        className="p-3 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-all"
                      >
                        <Plus size={20} />
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {formData.recurringMedicines.map(med => (
                        <span key={med} className="inline-flex items-center gap-2 px-3 py-1.5 bg-blue-50 text-blue-600 rounded-lg text-xs font-bold border border-blue-100">
                          {med}
                          <button
                            type="button"
                            onClick={() => setFormData({
                              ...formData,
                              recurringMedicines: formData.recurringMedicines.filter(m => m !== med)
                            })}
                            className="text-blue-400 hover:text-blue-600"
                          >
                            <X size={14} />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="pt-4 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-6 py-4 text-sm font-bold text-slate-500 hover:text-slate-900 hover:bg-slate-50 rounded-2xl transition-all"
                  >
                    Discard Changes
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex items-center gap-2 px-8 py-4 bg-blue-600 text-white text-sm font-bold rounded-2xl hover:bg-blue-700 transition-all shadow-lg shadow-blue-200 disabled:opacity-50 active:scale-[0.98]"
                  >
                    {loading ? (
                      <Loader2 className="animate-spin" size={20} />
                    ) : (
                      <>
                        {editingCustomer ? 'Save Changes' : 'Register Client'}
                        <ArrowUpRight size={18} />
                      </>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      {/* History Modal */}
      <AnimatePresence>
        {historyCustomer && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setHistoryCustomer(null)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-2xl overflow-hidden relative z-10 border border-white"
            >
              <div className="px-8 py-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-blue-600 text-white rounded-2xl flex items-center justify-center shadow-lg shadow-blue-200">
                    <History size={24} />
                  </div>
                  <div>
                    <h3 className="text-2xl font-black text-slate-900 tracking-tight">Purchase History</h3>
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-widest mt-1">{historyCustomer.name} • {historyCustomer.phone}</p>
                  </div>
                </div>
                <button 
                  onClick={() => setHistoryCustomer(null)} 
                  className="w-10 h-10 flex items-center justify-center text-slate-400 hover:text-slate-900 hover:bg-white rounded-xl transition-all shadow-sm"
                >
                  <X size={20} strokeWidth={2.5} />
                </button>
              </div>

              <div className="p-8 max-h-[60vh] overflow-y-auto space-y-6 scrollbar-hide">
                {customerSales.length > 0 ? (
                  <div className="space-y-4">
                    {customerSales.map((sale) => (
                      <div key={sale.id} className="p-5 rounded-3xl bg-slate-50 border border-slate-100 space-y-4">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className="p-2 bg-white rounded-xl border border-slate-100 text-blue-600">
                              <ClipboardList size={18} />
                            </div>
                            <div>
                              <p className="text-sm font-black text-slate-900">Sale #{sale.id.slice(0, 8).toUpperCase()}</p>
                              <div className="flex items-center gap-2 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                                <Calendar size={10} />
                                {format(new Date(sale.createdAt), 'MMM dd, yyyy • HH:mm')}
                              </div>
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="text-lg font-black text-blue-600">{formatCurrency(sale.total)}</p>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-green-100 text-green-700 rounded-md text-[10px] font-black uppercase tracking-widest">
                              <CheckCircle2 size={10} />
                              Paid
                            </span>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 gap-2">
                          {sale.items.map((item, idx) => (
                            <div key={idx} className="flex items-center justify-between bg-white/50 p-3 rounded-xl border border-slate-100/50">
                              <div className="flex items-center gap-3">
                                <Package size={14} className="text-slate-400" />
                                <span className="text-xs font-bold text-slate-700">{item.name}</span>
                              </div>
                              <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                                {item.quantity} x {formatCurrency(item.price)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-12 text-center">
                    <div className="w-20 h-20 bg-slate-50 rounded-full flex items-center justify-center mx-auto mb-4 text-slate-300">
                      <History size={40} />
                    </div>
                    <h4 className="text-sm font-bold text-slate-900 mb-1">No purchase history</h4>
                    <p className="text-xs text-slate-400 font-medium">This customer hasn't made any purchases yet.</p>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default Customers;
