import React, { useEffect, useState } from 'react';
import { collection, query, where, onSnapshot, limit, orderBy } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../components/AuthContext';
import { useNavigate } from 'react-router-dom';
import { Medicine, Sale, PurchaseRecord } from '../types';
import { 
  TrendingUp, 
  AlertTriangle, 
  Package, 
  DollarSign,
  ArrowUpRight,
  ArrowDownRight,
  Clock,
  History,
  Activity,
  ChevronRight,
  Server
} from 'lucide-react';
import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  LineChart,
  Line,
  Cell
} from 'recharts';
import { formatCurrency, cn, handleFirestoreError, OperationType } from '../lib/utils';
import { format, isBefore, isAfter, addDays, startOfMonth, endOfMonth } from 'date-fns';
import { motion, AnimatePresence } from 'motion/react';

const Dashboard: React.FC = () => {
  const { shop } = useAuth();
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [recentSales, setRecentSales] = useState<Sale[]>([]);
  const [systemInfo, setSystemInfo] = useState<any>(null);
  const [stats, setStats] = useState({
    totalMedicines: 0,
    lowStock: 0,
    expired: 0,
    expiringSoon: 0,
    monthlySales: 0,
    monthlyProfit: 0,
    totalPurchaseCost: 0,
    totalLifetimePurchase: 0
  });
  const navigate = useNavigate();

  useEffect(() => {
    // Fetch backend system info
    fetch('/api/system-info')
      .then(res => res.json())
      .then(data => setSystemInfo(data))
      .catch(err => console.error("Backend error:", err));

    if (!shop?.id) return;

    // Listen to medicines
    const qMed = query(collection(db, 'medicines'), where('shopId', '==', shop.id));
    const unsubMed = onSnapshot(qMed, (snapshot) => {
      const medList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Medicine));
      setMedicines(medList);
      
      const now = new Date();
      const fifteenDaysLater = addDays(now, 15);
      
      const activeMeds = medList.filter(m => m.quantity > 0);
      const lowStock = activeMeds.filter(m => m.quantity <= 10).length;
      const expired = activeMeds.filter(m => isBefore(new Date(m.expiryDate), now)).length;
      const expiringSoon = activeMeds.filter(m => 
        isBefore(new Date(m.expiryDate), fifteenDaysLater) && 
        isAfter(new Date(m.expiryDate), now)
      ).length;

      const totalPurchaseCost = medList.reduce((sum, m) => sum + (m.purchasePrice * m.quantity), 0);
      
      setStats(prev => ({
        ...prev,
        totalMedicines: activeMeds.length,
        lowStock,
        expired,
        expiringSoon,
        totalPurchaseCost
      }));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'medicines');
    });

    // Listen to sales
    const qSales = query(
      collection(db, 'sales'), 
      where('shopId', '==', shop.id),
      orderBy('createdAt', 'desc'),
      limit(10)
    );
    const unsubSales = onSnapshot(qSales, (snapshot) => {
      const salesList = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Sale));
      setRecentSales(salesList);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'sales');
    });

    // Monthly stats
    const start = startOfMonth(new Date()).toISOString();
    const end = endOfMonth(new Date()).toISOString();
    const qMonthly = query(
      collection(db, 'sales'),
      where('shopId', '==', shop.id),
      where('createdAt', '>=', start),
      where('createdAt', '<=', end)
    );
    const unsubMonthly = onSnapshot(qMonthly, (snapshot) => {
      let total = 0;
      let profit = 0;
      snapshot.docs.forEach(doc => {
        const data = doc.data() as Sale;
        total += data.total;
        profit += data.profit;
      });
      setStats(prev => ({
        ...prev,
        monthlySales: total,
        monthlyProfit: profit
      }));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'sales');
    });

    // Listen to purchase records
    console.log('Dashboard: Initializing purchase_records query with shopId:', shop.id);
    const qPurchases = query(collection(db, 'purchase_records'), where('shopId', '==', shop.id));
    const unsubPurchases = onSnapshot(qPurchases, (snapshot) => {
      console.log('Dashboard: Received purchase_records snapshot, size:', snapshot.size);
      let total = 0;
      snapshot.docs.forEach(doc => {
        const data = doc.data() as PurchaseRecord;
        total += data.totalCost;
      });
      setStats(prev => ({
        ...prev,
        totalLifetimePurchase: total
      }));
    }, (error) => {
      console.error('Dashboard: Error in purchase_records snapshot listener:', error);
      handleFirestoreError(error, OperationType.LIST, 'purchase_records');
    });

    return () => {
      unsubMed();
      unsubSales();
      unsubMonthly();
      unsubPurchases();
    };
  }, [shop?.id]);

  const chartData = recentSales.slice(0, 7).reverse().map(sale => ({
    date: format(new Date(sale.createdAt), 'MMM dd'),
    amount: sale.total
  }));

  const topMedicines = [...medicines]
    .filter(m => m.quantity > 0)
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 5);

  const lowStockMedicines = medicines
    .filter(m => m.quantity > 0 && m.quantity <= 10)
    .slice(0, 3);

  return (
    <div className="space-y-8 pb-8">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Dashboard Overview</h1>
          <p className="text-gray-500 font-medium">Welcome back, <span className="text-blue-600 font-bold">{shop?.name || 'Pharmacist'}</span></p>
        </div>
        <div className="flex items-center gap-3">
          <div className="px-5 py-2.5 bg-white border border-gray-100 rounded-2xl shadow-sm shadow-gray-200/50 flex items-center gap-3 text-sm font-bold text-gray-600">
            <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
            {format(new Date(), 'MMMM dd, yyyy')}
          </div>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        <StatCard 
          title="Inventory" 
          value={stats.totalMedicines} 
          icon={Package} 
          color="blue" 
          description="Total items in stock"
          delay={0}
          onClick={() => navigate('/inventory')}
        />
        <StatCard 
          title="Low Stock" 
          value={stats.lowStock} 
          icon={AlertTriangle} 
          color="orange" 
          alert={stats.lowStock > 0}
          description="Items needing restock"
          delay={0.1}
          onClick={() => navigate('/inventory', { state: { tab: 'active' } })}
        />
        <StatCard 
          title="Expiring" 
          value={stats.expiringSoon} 
          icon={Clock} 
          color="orange" 
          alert={stats.expiringSoon > 0}
          description="Within 15 days"
          delay={0.2}
          onClick={() => navigate('/inventory', { state: { tab: 'expiring' } })}
        />
        <StatCard 
          title="Expired" 
          value={stats.expired} 
          icon={AlertTriangle} 
          color="red" 
          alert={stats.expired > 0}
          description="Past expiry date"
          delay={0.3}
          onClick={() => navigate('/inventory', { state: { tab: 'expired' } })}
        />
        <StatCard 
          title="Total Purchase" 
          value={formatCurrency(stats.totalLifetimePurchase)} 
          icon={History} 
          color="blue" 
          description="Lifetime purchase cost"
          delay={0.4}
        />
        <StatCard 
          title="Unsold Stock" 
          value={formatCurrency(stats.totalPurchaseCost)} 
          icon={TrendingUp} 
          color="orange" 
          description="Current stock value"
          delay={0.5}
        />
        <StatCard 
          title="Monthly Revenue" 
          value={formatCurrency(stats.monthlySales)} 
          icon={DollarSign} 
          color="green" 
          trend="+12%"
          description="Total revenue this month"
          delay={0.6}
        />
        {systemInfo && (
          <StatCard 
            title="System Status" 
            value="Online" 
            icon={Server} 
            color="blue" 
            description={`Node: ${systemInfo.nodeVersion}`}
            delay={0.7}
          />
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Sales Chart */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="lg:col-span-2 bg-white p-8 rounded-[2.5rem] border border-gray-100 shadow-sm shadow-gray-200/50"
        >
          <div className="flex items-center justify-between mb-8">
            <div>
              <h3 className="text-lg font-black text-gray-900 tracking-tight">Sales Performance</h3>
              <p className="text-sm text-gray-400 font-medium">Revenue trends for the last 7 transactions</p>
            </div>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 bg-blue-500 rounded-full" />
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Revenue</span>
              </div>
            </div>
          </div>
          <div className="h-[350px] min-h-[350px] w-full">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <BarChart data={chartData}>
                <defs>
                  <linearGradient id="barGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#3b82f6" stopOpacity={1} />
                    <stop offset="100%" stopColor="#60a5fa" stopOpacity={0.8} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis 
                  dataKey="date" 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{fontSize: 10, fill: '#94a3b8', fontWeight: 700}} 
                  dy={10}
                />
                <YAxis 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{fontSize: 10, fill: '#94a3b8', fontWeight: 700}}
                  tickFormatter={(value) => `$${value}`}
                />
                <Tooltip 
                  contentStyle={{ 
                    borderRadius: '20px', 
                    border: 'none', 
                    boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)',
                    padding: '16px'
                  }}
                  cursor={{ fill: '#f8fafc', radius: 12 }}
                />
                <Bar dataKey="amount" fill="url(#barGradient)" radius={[8, 8, 0, 0]} barSize={40} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        {/* Stock Distribution & Alerts */}
        <div className="space-y-8">
          <motion.div 
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.6 }}
            className="bg-white p-8 rounded-[2.5rem] border border-gray-100 shadow-sm shadow-gray-200/50"
          >
            <div className="mb-8">
              <h3 className="text-lg font-black text-gray-900 tracking-tight">Stock Distribution</h3>
              <p className="text-sm text-gray-400 font-medium">Top 5 items by quantity</p>
            </div>
            <div className="space-y-6">
              {topMedicines.map((med) => (
                <div key={med.id} className="group cursor-default">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-gray-800 truncate group-hover:text-blue-600 transition-colors">{med.name}</p>
                      <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">{med.category}</p>
                    </div>
                    <span className="text-sm font-black text-gray-900">{med.quantity}</span>
                  </div>
                  <div className="w-full bg-gray-50 rounded-full h-2 overflow-hidden border border-gray-100">
                    <motion.div 
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min((med.quantity / 100) * 100, 100)}%` }}
                      transition={{ duration: 1.5, ease: "circOut" }}
                      className={cn(
                        "h-full rounded-full transition-colors",
                        med.quantity < 20 ? "bg-orange-500" : "bg-blue-600"
                      )}
                    />
                  </div>
                </div>
              ))}
              {topMedicines.length === 0 && (
                <div className="text-center py-12">
                  <Package size={40} className="mx-auto text-gray-100 mb-3" />
                  <p className="text-xs text-gray-400 font-bold uppercase tracking-widest">No inventory data</p>
                </div>
              )}
            </div>
          </motion.div>

          {/* Low Stock Alerts */}
          {lowStockMedicines.length > 0 && (
            <motion.div 
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.7 }}
              className="bg-orange-50 p-6 rounded-[2rem] border border-orange-100"
            >
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2 bg-orange-100 text-orange-600 rounded-xl">
                  <AlertTriangle size={20} />
                </div>
                <h4 className="text-sm font-black text-orange-900 uppercase tracking-tight">Critical Alerts</h4>
              </div>
              <div className="space-y-3">
                {lowStockMedicines.map(med => (
                  <div key={med.id} className="flex items-center justify-between bg-white/50 p-3 rounded-xl border border-orange-200/50">
                    <span className="text-xs font-bold text-orange-900">{med.name}</span>
                    <span className="text-[10px] font-black bg-orange-100 text-orange-700 px-2 py-0.5 rounded-lg">{med.quantity} left</span>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </div>
      </div>

      {/* Recent Transactions */}
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.8 }}
        className="bg-white rounded-[2.5rem] border border-gray-100 shadow-sm shadow-gray-200/50 overflow-hidden"
      >
        <div className="px-8 py-6 border-b border-gray-50 flex items-center justify-between bg-gray-50/30">
          <div>
            <h3 className="text-lg font-black text-gray-900 tracking-tight">Recent Transactions</h3>
            <p className="text-sm text-gray-400 font-medium">Latest sales activities across your shop</p>
          </div>
          <button className="group flex items-center gap-2 px-4 py-2 text-xs font-bold text-blue-600 hover:bg-blue-50 rounded-xl transition-all">
            View All History
            <ChevronRight size={14} className="group-hover:translate-x-1 transition-transform" />
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-gray-50/50 text-[10px] font-bold text-gray-400 uppercase tracking-[0.2em]">
                <th className="px-8 py-5">Transaction ID</th>
                <th className="px-8 py-5">Items Sold</th>
                <th className="px-8 py-5">Total Amount</th>
                <th className="px-8 py-5">Net Profit</th>
                <th className="px-8 py-5">Date & Time</th>
                <th className="px-8 py-5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {recentSales.map((sale) => (
                <tr key={sale.id} className="hover:bg-gray-50/50 transition-colors group">
                  <td className="px-8 py-6">
                    <span className="text-sm font-black text-gray-900 group-hover:text-blue-600 transition-colors tracking-tight">#{sale.id.slice(0, 8).toUpperCase()}</span>
                  </td>
                  <td className="px-8 py-6">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 bg-gray-100 rounded-xl flex items-center justify-center text-gray-500 text-xs font-black border border-gray-200 group-hover:bg-white transition-colors">
                        {sale.items.length}
                      </div>
                      <span className="text-xs text-gray-400 font-bold uppercase tracking-widest">Products</span>
                    </div>
                  </td>
                  <td className="px-8 py-6">
                    <span className="text-sm font-black text-gray-900 tracking-tight">{formatCurrency(sale.total)}</span>
                  </td>
                  <td className="px-8 py-6">
                    <div className="flex items-center gap-1 text-green-600 font-black text-sm tracking-tight">
                      <ArrowUpRight size={14} />
                      {formatCurrency(sale.profit)}
                    </div>
                  </td>
                  <td className="px-8 py-6">
                    <div className="flex flex-col">
                      <span className="text-sm text-gray-700 font-bold tracking-tight">{format(new Date(sale.createdAt), 'MMM dd, yyyy')}</span>
                      <span className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">{format(new Date(sale.createdAt), 'HH:mm a')}</span>
                    </div>
                  </td>
                  <td className="px-8 py-6">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] font-bold bg-green-50 text-green-600 rounded-xl uppercase tracking-wider border border-green-100">
                      <div className="w-1.5 h-1.5 bg-green-600 rounded-full animate-pulse" />
                      Completed
                    </span>
                  </td>
                </tr>
              ))}
              {recentSales.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-8 py-20 text-center">
                    <div className="flex flex-col items-center">
                      <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center text-gray-200 mb-4">
                        <History size={40} />
                      </div>
                      <p className="text-sm text-gray-400 font-bold uppercase tracking-widest">No recent transactions</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </motion.div>
    </div>
  );
};

interface StatCardProps {
  title: string;
  value: string | number;
  icon: any;
  color: 'blue' | 'green' | 'orange' | 'red';
  trend?: string;
  alert?: boolean;
  description?: string;
  delay?: number;
  onClick?: () => void;
}

const StatCard: React.FC<StatCardProps> = ({ title, value, icon: Icon, color, trend, alert, description, delay = 0, onClick }) => {
  const colors = {
    blue: "bg-blue-50 text-blue-600 border-blue-100",
    green: "bg-green-50 text-green-600 border-green-100",
    orange: "bg-orange-50 text-orange-600 border-orange-100",
    red: "bg-red-50 text-red-600 border-red-100"
  };

  return (
    <motion.div 
      initial={{ opacity: 0, y: 20 }}
      whileHover={{ y: -5, scale: 1.02 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, type: "spring", stiffness: 100 }}
      onClick={onClick}
      className={cn(
        "bg-white p-6 rounded-[2rem] border shadow-sm shadow-gray-200/50 transition-all hover:shadow-2xl hover:shadow-blue-500/5 group relative overflow-hidden",
        alert ? "border-red-200 ring-4 ring-red-50" : "border-gray-100",
        onClick && "cursor-pointer"
      )}
    >
      {alert && (
        <div className="absolute top-0 right-0 w-16 h-16 bg-red-500/5 -mr-8 -mt-8 rounded-full blur-2xl" />
      )}
      <div className="flex items-center justify-between mb-6 relative z-10">
        <div className={cn("p-4 rounded-2xl border transition-colors group-hover:bg-white", colors[color])}>
          <Icon size={24} />
        </div>
        {trend && (
          <div className="flex items-center gap-1 text-[10px] font-bold text-green-600 bg-green-50 px-3 py-1.5 rounded-xl border border-green-100 uppercase tracking-wider">
            <ArrowUpRight size={12} />
            {trend}
          </div>
        )}
      </div>
      <div className="relative z-10">
        <h4 className="text-[10px] font-bold text-gray-400 uppercase tracking-[0.2em] mb-1">{title}</h4>
        <p className="text-2xl font-black text-gray-900 tracking-tighter mb-1">{value}</p>
        {description && <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest opacity-60">{description}</p>}
      </div>
    </motion.div>
  );
};

export default Dashboard;
