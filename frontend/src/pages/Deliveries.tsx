// ============================================================
// Deliveries — Customer Medicine Delivery Tracking
// ============================================================
// Tracks scheduled medicine deliveries to customers:
//   - Summary cards: due today, overdue, upcoming, stock problems
//   - Delivery table with customer, medicine, quantity, and dates
//   - Search by customer name, medicine name, or status
//   - Filter by: All, Today, Soon, Overdue, Stock Shortages
//   - Color-coded timing status (overdue=red, due_today=orange, etc.)
//   - Stock availability badges (available=green, shortage=red)
//
// Data is fetched from GET /deliveries on mount.
// Delivery statuses and stock status are computed by the backend.
// ============================================================

import React, { useEffect, useMemo, useState } from 'react';
import { CustomerDelivery } from '../types';
import { api } from '../lib/apiClient';
import LoadingScreen from '../components/LoadingScreen';
import { useToast } from '../components/ToastContext';
import { cn } from '../lib/utils';
import { CalendarClock, Package, Search, AlertTriangle, CheckCircle2, Truck } from 'lucide-react';
import { format } from 'date-fns';
import { motion, AnimatePresence } from 'motion/react';

type Filter = 'all' | 'overdue' | 'due_today' | 'due_soon' | 'shortage';

const timingLabel: Record<string, string> = {
  overdue: 'Overdue',
  due_today: 'Due Today',
  due_soon: 'Due Soon',
  upcoming: 'Upcoming',
};

const stockLabel: Record<string, string> = {
  available: 'Available',
  unavailable: 'Unavailable',
  insufficient: 'Insufficient Stock',
  future_shortage: 'Future Shortage',
};

const Deliveries: React.FC = () => {
  const { showToast } = useToast();

  // --------------------------------------------------------------
  // State
  // --------------------------------------------------------------
  const [deliveries, setDeliveries] = useState<CustomerDelivery[]>([]); // All deliveries
  const [loading, setLoading] = useState(true);                        // Loading state
  const [searchTerm, setSearchTerm] = useState('');                    // Search filter
  const [filter, setFilter] = useState<Filter>('all');                 // Timing/stock filter

  // --------------------------------------------------------------
  // Data Fetching
  // --------------------------------------------------------------
  useEffect(() => {
    api.get<CustomerDelivery[]>('/deliveries')
      .then(setDeliveries)
      .catch(() => showToast({ type: 'error', title: 'Deliveries could not load', message: 'Please refresh the page or try again shortly.' }))
      .finally(() => setLoading(false));
  }, []);

  // --------------------------------------------------------------
  // Filtering
  // --------------------------------------------------------------
  // Memoized filter: combines search term and timing/stock status filters.
  const filtered = useMemo(() => deliveries.filter((delivery) => {
    const term = searchTerm.toLowerCase();
    const matchesSearch = delivery.customerName.toLowerCase().includes(term) ||
      delivery.medicineName.toLowerCase().includes(term) ||
      delivery.deliveryStatus.toLowerCase().includes(term);
    const hasShortage = ['unavailable', 'insufficient', 'future_shortage'].includes(delivery.stockStatus);
    const matchesFilter = filter === 'all' || delivery.timingStatus === filter || (filter === 'shortage' && hasShortage);
    return matchesSearch && matchesFilter;
  }), [deliveries, searchTerm, filter]);

  if (loading) return <LoadingScreen compact title="Loading deliveries" message="Checking upcoming customer medicine schedules..." />;

  return (
    <div className="space-y-8 pb-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Customer Deliveries</h1>
          <p className="text-gray-500 font-medium">Track upcoming medicine deliveries and stock readiness</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Summary title="Due Today" value={deliveries.filter(d => d.timingStatus === 'due_today').length} icon={CalendarClock} color="blue" />
        <Summary title="Overdue" value={deliveries.filter(d => d.timingStatus === 'overdue').length} icon={AlertTriangle} color="red" />
        <Summary title="Upcoming" value={deliveries.filter(d => d.timingStatus === 'due_soon' || d.timingStatus === 'upcoming').length} icon={Truck} color="blue" />
        <Summary title="Stock Problems" value={deliveries.filter(d => ['unavailable', 'insufficient', 'future_shortage'].includes(d.stockStatus)).length} icon={Package} color="orange" />
      </div>

      <div className="bg-white p-4 rounded-3xl border border-gray-100 shadow-sm shadow-gray-200/50 flex flex-col lg:flex-row gap-4">
        <div className="relative flex-1 group"><Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-blue-600 transition-colors" size={20} /><input type="text" placeholder="Search customer, medicine, or delivery status..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="w-full pl-12 pr-4 py-3 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-600 outline-none transition-all text-gray-900 placeholder-gray-400 font-medium" /></div>
        <div className="flex items-center gap-2 p-1 bg-gray-50 rounded-2xl overflow-x-auto">
          {[
            ['all', 'All'],
            ['due_today', 'Today'],
            ['due_soon', 'Soon'],
            ['overdue', 'Overdue'],
            ['shortage', 'Shortages'],
          ].map(([id, label]) => <button key={id} onClick={() => setFilter(id as Filter)} className={cn('px-5 py-2 text-xs font-bold uppercase tracking-widest rounded-xl transition-all whitespace-nowrap', filter === id ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-400 hover:text-gray-600')}>{label}</button>)}
        </div>
      </div>

      <div className="bg-white rounded-[2.5rem] border border-gray-100 shadow-sm shadow-gray-200/50 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead><tr className="bg-gray-50/50 text-[10px] font-bold text-gray-400 uppercase tracking-[0.2em]"><th className="px-8 py-5">Customer</th><th className="px-8 py-5">Medicine</th><th className="px-8 py-5">Quantity</th><th className="px-8 py-5">Delivery Date</th><th className="px-8 py-5">Status</th><th className="px-8 py-5">Stock</th></tr></thead>
            <tbody className="divide-y divide-gray-50">
              <AnimatePresence mode="popLayout">
                {filtered.map((delivery) => (
                  <motion.tr key={delivery.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="hover:bg-gray-50/50 transition-colors">
                    <td className="px-8 py-6"><p className="text-sm font-black text-gray-900">{delivery.customerName}</p><p className="text-xs text-gray-400 font-medium">{delivery.customerPhone || 'No phone'}</p></td>
                    <td className="px-8 py-6"><p className="text-sm font-bold text-gray-800">{delivery.medicineName}</p><p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">{delivery.medicineStrength || 'Medicine'}</p></td>
                    <td className="px-8 py-6"><p className="text-sm font-black text-gray-900">Required: {delivery.requiredQuantity}</p><p className="text-xs text-gray-400 font-bold">Available: {delivery.availableQuantity}</p></td>
                    <td className="px-8 py-6"><p className="text-sm font-bold text-gray-700">{format(new Date(delivery.deliveryDate), 'MMM dd, yyyy')}</p><Badge value={timingLabel[delivery.timingStatus]} tone={delivery.timingStatus === 'overdue' ? 'red' : delivery.timingStatus === 'due_today' ? 'orange' : 'blue'} /></td>
                    <td className="px-8 py-6"><Badge value={delivery.deliveryStatus} tone={delivery.deliveryStatus === 'completed' ? 'green' : 'blue'} /></td>
                    <td className="px-8 py-6"><Badge value={stockLabel[delivery.stockStatus]} tone={delivery.stockStatus === 'available' ? 'green' : 'red'} /></td>
                  </motion.tr>
                ))}
              </AnimatePresence>
            </tbody>
          </table>
        </div>
        {filtered.length === 0 && <div className="py-20 text-center"><CheckCircle2 size={40} className="mx-auto text-gray-200 mb-3" /><p className="text-sm text-gray-400 font-bold uppercase tracking-widest">No deliveries found</p></div>}
      </div>
    </div>
  );
};

const Summary: React.FC<{ title: string; value: number; icon: any; color: 'blue' | 'red' | 'orange' }> = ({ title, value, icon: Icon, color }) => (
  <div className="bg-white p-6 rounded-[2rem] border border-gray-100 shadow-sm shadow-gray-200/50"><div className="flex items-center justify-between"><div><p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">{title}</p><p className="text-3xl font-black text-gray-900">{value}</p></div><div className={cn('p-4 rounded-2xl', color === 'red' ? 'bg-red-50 text-red-600' : color === 'orange' ? 'bg-orange-50 text-orange-600' : 'bg-blue-50 text-blue-600')}><Icon size={24} /></div></div></div>
);

const Badge: React.FC<{ value: string; tone: 'green' | 'blue' | 'orange' | 'red' }> = ({ value, tone }) => (
  <span className={cn('inline-flex items-center px-3 py-1.5 text-[10px] font-bold rounded-xl uppercase tracking-wider border mt-1', tone === 'green' && 'bg-green-50 text-green-600 border-green-100', tone === 'blue' && 'bg-blue-50 text-blue-600 border-blue-100', tone === 'orange' && 'bg-orange-50 text-orange-600 border-orange-100', tone === 'red' && 'bg-red-50 text-red-600 border-red-100')}>{value.replace(/_/g, ' ')}</span>
);

export default Deliveries;
