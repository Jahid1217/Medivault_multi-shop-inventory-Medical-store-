import React, { useEffect, useState } from 'react';
import { collection, query, where, onSnapshot, orderBy } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../components/AuthContext';
import { Sale } from '../types';
import { 
  Search, 
  Calendar, 
  Download, 
  Filter,
  ChevronRight,
  History,
  TrendingUp,
  DollarSign,
  User,
  ArrowUpRight,
  ArrowDownRight,
  CalendarDays,
  Users
} from 'lucide-react';
import { formatCurrency, cn, handleFirestoreError, OperationType } from '../lib/utils';
import { format, startOfDay, endOfDay, isWithinInterval, startOfWeek, startOfMonth } from 'date-fns';
import { motion, AnimatePresence } from 'motion/react';

const Sales: React.FC = () => {
  const { shop, profile } = useAuth();
  const [sales, setSales] = useState<Sale[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [dateFilter, setDateFilter] = useState('all');
  const [employeeFilter, setEmployeeFilter] = useState('all');

  const isAdmin = profile?.role === 'admin';

  useEffect(() => {
    if (!shop?.id) return;
    const q = query(
      collection(db, 'sales'), 
      where('shopId', '==', shop.id),
      orderBy('createdAt', 'desc')
    );
    const unsub = onSnapshot(q, (snapshot) => {
      setSales(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Sale)));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'sales');
    });
    return unsub;
  }, [shop?.id]);

  const filteredSales = sales.filter(sale => {
    const matchesSearch = sale.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (sale as any).customerName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (sale as any).employeeName?.toLowerCase().includes(searchTerm.toLowerCase());
    
    const matchesEmployee = employeeFilter === 'all' || (sale as any).employeeId === employeeFilter;

    if (!matchesEmployee) return false;

    const saleDate = new Date(sale.createdAt);
    const today = new Date();

    if (dateFilter === 'today') {
      return matchesSearch && isWithinInterval(saleDate, {
        start: startOfDay(today),
        end: endOfDay(today)
      });
    }

    if (dateFilter === 'week') {
      return matchesSearch && isWithinInterval(saleDate, {
        start: startOfWeek(today),
        end: endOfDay(today)
      });
    }

    if (dateFilter === 'month') {
      return matchesSearch && isWithinInterval(saleDate, {
        start: startOfMonth(today),
        end: endOfDay(today)
      });
    }
    
    return matchesSearch;
  });

  const totalRevenue = filteredSales.reduce((sum, s) => sum + s.total, 0);
  const totalProfit = filteredSales.reduce((sum, s) => sum + s.profit, 0);

  // Get unique employees for filtering
  const employees = Array.from(new Set(sales.map(s => JSON.stringify({ id: (s as any).employeeId, name: (s as any).employeeName }))))
    .map((s: string) => JSON.parse(s) as { id: string, name: string })
    .filter(e => e.id && e.name);

  return (
    <div className="space-y-8 pb-8">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Sales Analytics</h1>
          <p className="text-gray-500 font-medium">Track your pharmacy revenue, profit, and transaction history</p>
        </div>
        <button className="flex items-center gap-2 px-6 py-2.5 bg-white border border-gray-200 rounded-2xl text-sm font-bold text-gray-600 hover:bg-gray-50 transition-all shadow-sm active:scale-[0.98]">
          <Download size={18} className="text-blue-500" />
          Export Report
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
              <History size={24} />
            </div>
            <div className="flex items-center gap-1 text-green-600 bg-green-50 px-2 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider">
              <ArrowUpRight size={12} />
              <span>Active</span>
            </div>
          </div>
          <h4 className="text-xs font-bold text-gray-400 uppercase tracking-[0.2em] mb-1">Total Transactions</h4>
          <p className="text-3xl font-black text-gray-900 tracking-tighter">{filteredSales.length}</p>
          <p className="text-xs text-gray-400 font-medium mt-2">Processed orders in selected period</p>
        </motion.div>

        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-white p-6 rounded-[2rem] border border-gray-100 shadow-sm shadow-gray-200/50"
        >
          <div className="flex items-center justify-between mb-4">
            <div className="p-3 bg-green-50 text-green-600 rounded-2xl border border-green-100">
              <TrendingUp size={24} />
            </div>
            <div className="flex items-center gap-1 text-green-600 bg-green-50 px-2 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider">
              <ArrowUpRight size={12} />
              <span>Revenue</span>
            </div>
          </div>
          <h4 className="text-xs font-bold text-gray-400 uppercase tracking-[0.2em] mb-1">Total Revenue</h4>
          <p className="text-3xl font-black text-gray-900 tracking-tighter">{formatCurrency(totalRevenue)}</p>
          <p className="text-xs text-gray-400 font-medium mt-2">Gross income from all sales</p>
        </motion.div>

        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="bg-white p-6 rounded-[2rem] border border-gray-100 shadow-sm shadow-gray-200/50"
        >
          <div className="flex items-center justify-between mb-4">
            <div className="p-3 bg-orange-50 text-orange-600 rounded-2xl border border-orange-100">
              <DollarSign size={24} />
            </div>
            <div className="flex items-center gap-1 text-orange-600 bg-orange-50 px-2 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider">
              <ArrowUpRight size={12} />
              <span>Profit</span>
            </div>
          </div>
          <h4 className="text-xs font-bold text-gray-400 uppercase tracking-[0.2em] mb-1">Total Profit</h4>
          <p className="text-3xl font-black text-gray-900 tracking-tighter">{formatCurrency(totalProfit)}</p>
          <p className="text-xs text-gray-400 font-medium mt-2">Net earnings after product costs</p>
        </motion.div>
      </div>

      {/* Filters Section */}
      <div className="bg-white p-4 rounded-3xl border border-gray-100 shadow-sm shadow-gray-200/50 flex flex-col lg:flex-row gap-4">
        <div className="relative flex-1 group">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-blue-600 transition-colors" size={20} />
          <input
            type="text"
            placeholder="Search by Order ID, Customer, or Employee..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-12 pr-4 py-3 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-600 outline-none transition-all text-gray-900 placeholder-gray-400 font-medium"
          />
        </div>
        
        <div className="flex flex-wrap items-center gap-3">
          {isAdmin && (
            <div className="flex items-center gap-3 px-4 py-2 bg-gray-50 rounded-2xl border border-transparent hover:border-gray-100 transition-all">
              <Users size={18} className="text-gray-400" />
              <select 
                value={employeeFilter}
                onChange={(e) => setEmployeeFilter(e.target.value)}
                className="text-sm font-bold text-gray-600 bg-transparent outline-none cursor-pointer"
              >
                <option value="all">All Employees</option>
                {employees.map(e => (
                  <option key={e.id} value={e.id}>{e.name}</option>
                ))}
              </select>
            </div>
          )}
          
          <div className="flex items-center gap-1.5 p-1 bg-gray-50 rounded-2xl">
            {[
              { id: 'all', label: 'All Time' },
              { id: 'today', label: 'Today' },
              { id: 'week', label: 'Week' },
              { id: 'month', label: 'Month' }
            ].map((tab) => (
              <button 
                key={tab.id}
                onClick={() => setDateFilter(tab.id)}
                className={cn(
                  "px-4 py-2 text-[10px] font-bold uppercase tracking-widest rounded-xl transition-all",
                  dateFilter === tab.id ? "bg-white text-blue-600 shadow-sm" : "text-gray-400 hover:text-gray-600"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Sales List (Table on Desktop, Cards on Mobile) */}
      <div className="bg-white rounded-[2.5rem] border border-gray-100 shadow-sm shadow-gray-200/50 overflow-hidden">
        {/* Desktop Table View */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-gray-50/50 text-[10px] font-bold text-gray-400 uppercase tracking-[0.2em]">
                <th className="px-8 py-5">Order Details</th>
                <th className="px-8 py-5">Customer Info</th>
                <th className="px-8 py-5">Employee</th>
                <th className="px-8 py-5">Items Sold</th>
                <th className="px-8 py-5">Financials</th>
                <th className="px-8 py-5">Timestamp</th>
                <th className="px-8 py-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              <AnimatePresence mode="popLayout">
                {filteredSales.map((sale) => (
                  <motion.tr 
                    layout
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    key={sale.id} 
                    className="hover:bg-gray-50/50 transition-colors group"
                  >
                    <td className="px-8 py-6">
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center text-blue-600 border border-blue-100 group-hover:bg-white transition-colors">
                          <History size={18} />
                        </div>
                        <div>
                          <p className="text-sm font-black text-gray-900 tracking-tight">#{sale.id.slice(0, 8)}</p>
                          <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">Transaction ID</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-8 py-6">
                      <div className="flex flex-col">
                        <span className="text-sm font-bold text-gray-900">{(sale as any).customerName || 'Guest Customer'}</span>
                        <span className="text-xs text-gray-400 font-medium">{(sale as any).customerPhone || 'No phone provided'}</span>
                      </div>
                    </td>
                    <td className="px-8 py-6">
                      <div className="flex items-center gap-2">
                        <div className="w-6 h-6 bg-gray-100 rounded-full flex items-center justify-center text-[10px] font-bold text-gray-500">
                          {((sale as any).employeeName || 'U').charAt(0)}
                        </div>
                        <span className="text-sm font-medium text-gray-600">{(sale as any).employeeName || 'Unknown'}</span>
                      </div>
                    </td>
                    <td className="px-8 py-6">
                      <div className="flex -space-x-2 overflow-hidden">
                        {sale.items.slice(0, 3).map((item, i) => (
                          <div key={i} className="inline-block h-8 w-8 rounded-xl ring-2 ring-white bg-blue-50 flex items-center justify-center text-[10px] font-bold text-blue-600 border border-blue-100">
                            {item.name.charAt(0)}
                          </div>
                        ))}
                        {sale.items.length > 3 && (
                          <div className="inline-block h-8 w-8 rounded-xl ring-2 ring-white bg-gray-50 flex items-center justify-center text-[10px] font-bold text-gray-400 border border-gray-100">
                            +{sale.items.length - 3}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="px-8 py-6">
                      <div className="flex flex-col">
                        <span className="text-sm font-black text-gray-900">{formatCurrency(sale.total)}</span>
                        <span className="text-[10px] text-green-600 font-bold uppercase tracking-widest">Profit: {formatCurrency(sale.profit)}</span>
                      </div>
                    </td>
                    <td className="px-8 py-6">
                      <div className="flex flex-col">
                        <span className="text-sm font-bold text-gray-700">{format(new Date(sale.createdAt), 'MMM dd, yyyy')}</span>
                        <span className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">{format(new Date(sale.createdAt), 'HH:mm a')}</span>
                      </div>
                    </td>
                    <td className="px-8 py-6 text-right">
                      <button className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-all transform group-hover:translate-x-1">
                        <ChevronRight size={20} />
                      </button>
                    </td>
                  </motion.tr>
                ))}
              </AnimatePresence>
            </tbody>
          </table>
        </div>

        {/* Mobile Card View */}
        <div className="md:hidden divide-y divide-gray-50">
          <AnimatePresence mode="popLayout">
            {filteredSales.map((sale) => (
              <motion.div
                layout
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                key={sale.id}
                className="p-6 space-y-4 active:bg-gray-50 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center text-blue-600 border border-blue-100">
                      <History size={18} />
                    </div>
                    <div>
                      <p className="text-sm font-black text-gray-900 tracking-tight">#{sale.id.slice(0, 8)}</p>
                      <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">{format(new Date(sale.createdAt), 'MMM dd, HH:mm a')}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-black text-gray-900">{formatCurrency(sale.total)}</p>
                    <p className="text-[10px] text-green-600 font-bold uppercase tracking-widest">Profit: {formatCurrency(sale.profit)}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 py-2">
                  <div>
                    <p className="text-[8px] text-gray-400 font-bold uppercase tracking-widest mb-1">Customer</p>
                    <p className="text-xs font-bold text-gray-900">{(sale as any).customerName || 'Guest'}</p>
                  </div>
                  <div>
                    <p className="text-[8px] text-gray-400 font-bold uppercase tracking-widest mb-1">Employee</p>
                    <p className="text-xs font-medium text-gray-600">{(sale as any).employeeName || 'Unknown'}</p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <div className="flex -space-x-2 overflow-hidden">
                    {sale.items.slice(0, 4).map((item, i) => (
                      <div key={i} className="inline-block h-6 w-6 rounded-lg ring-2 ring-white bg-blue-50 flex items-center justify-center text-[8px] font-bold text-blue-600 border border-blue-100">
                        {item.name.charAt(0)}
                      </div>
                    ))}
                    {sale.items.length > 4 && (
                      <div className="inline-block h-6 w-6 rounded-lg ring-2 ring-white bg-gray-50 flex items-center justify-center text-[8px] font-bold text-gray-400 border border-gray-100">
                        +{sale.items.length - 4}
                      </div>
                    )}
                  </div>
                  <button className="text-blue-600 text-[10px] font-black uppercase tracking-widest flex items-center gap-1">
                    Details <ChevronRight size={14} />
                  </button>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        {filteredSales.length === 0 && (
          <div className="px-8 py-20 text-center">
            <div className="flex flex-col items-center">
              <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center text-gray-200 mb-4">
                <History size={40} />
              </div>
              <p className="text-sm text-gray-400 font-bold uppercase tracking-widest">No sales records found</p>
              <p className="text-xs text-gray-400 mt-1">Try adjusting your filters or search terms</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Sales;
