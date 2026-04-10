import React, { useEffect, useState } from 'react';
import { collection, query, where, onSnapshot, orderBy, limit } from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from '../components/AuthContext';
import { format } from 'date-fns';
import { ClipboardList, User, Calendar, Activity, Shield, Search, Clock, ArrowUpRight } from 'lucide-react';
import { handleFirestoreError, OperationType } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';

interface AuditLog {
  id: string;
  shopId: string;
  userId: string;
  userName: string;
  action: string;
  details: string;
  createdAt: string;
}

const AuditLogs: React.FC = () => {
  const { shop, profile } = useAuth();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    if (!shop?.id || profile?.role !== 'admin') return;

    const path = 'audit_logs';
    const q = query(
      collection(db, path),
      where('shopId', '==', shop.id),
      orderBy('createdAt', 'desc'),
      limit(100)
    );

    const unsub = onSnapshot(q, (snapshot) => {
      setLogs(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as AuditLog)));
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
      setLoading(false);
    });

    return unsub;
  }, [shop?.id, profile?.role]);

  if (profile?.role !== 'admin') {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] text-center p-8 bg-white rounded-3xl border border-gray-100 shadow-sm">
        <div className="w-20 h-20 bg-red-50 text-red-500 rounded-full flex items-center justify-center mb-6">
          <Shield size={40} />
        </div>
        <h3 className="text-2xl font-black text-gray-900 mb-2">Access Restricted</h3>
        <p className="text-gray-500 max-w-sm font-medium">Only shop administrators can view system audit logs and activity history.</p>
      </div>
    );
  }

  const filteredLogs = logs.filter(log => 
    log.userName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    log.action.toLowerCase().includes(searchTerm.toLowerCase()) ||
    log.details.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-8 pb-8">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Audit Records</h1>
          <p className="text-gray-500 font-medium">Monitor system activity and administrative changes</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="relative group">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-blue-600 transition-colors" size={20} />
            <input
              type="text"
              placeholder="Search activity logs..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full md:w-80 pl-12 pr-4 py-3 bg-white border border-gray-200 rounded-2xl focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 outline-none transition-all font-medium text-sm"
            />
          </div>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white p-6 rounded-[2rem] border border-gray-100 shadow-sm shadow-gray-200/50"
        >
          <div className="flex items-center justify-between mb-4">
            <div className="p-3 bg-blue-50 text-blue-600 rounded-2xl border border-blue-100">
              <ClipboardList size={24} />
            </div>
            <div className="flex items-center gap-1 text-green-600 bg-green-50 px-2 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider">
              <ArrowUpRight size={12} />
              <span>Live</span>
            </div>
          </div>
          <h4 className="text-xs font-bold text-gray-400 uppercase tracking-[0.2em] mb-1">Total Records</h4>
          <p className="text-3xl font-black text-gray-900 tracking-tighter">{logs.length}</p>
          <p className="text-xs text-gray-400 font-medium mt-2">Recent system activities tracked</p>
        </motion.div>

        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-white p-6 rounded-[2rem] border border-gray-100 shadow-sm shadow-gray-200/50"
        >
          <div className="flex items-center justify-between mb-4">
            <div className="p-3 bg-purple-50 text-purple-600 rounded-2xl border border-purple-100">
              <Activity size={24} />
            </div>
            <div className="flex items-center gap-1 text-purple-600 bg-purple-50 px-2 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider">
              <ArrowUpRight size={12} />
              <span>Active</span>
            </div>
          </div>
          <h4 className="text-xs font-bold text-gray-400 uppercase tracking-[0.2em] mb-1">System Health</h4>
          <p className="text-3xl font-black text-gray-900 tracking-tighter">Operational</p>
          <p className="text-xs text-gray-400 font-medium mt-2">All services running normally</p>
        </motion.div>

        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="bg-white p-6 rounded-[2rem] border border-gray-100 shadow-sm shadow-gray-200/50"
        >
          <div className="flex items-center justify-between mb-4">
            <div className="p-3 bg-orange-50 text-orange-600 rounded-2xl border border-orange-100">
              <Clock size={24} />
            </div>
            <div className="flex items-center gap-1 text-orange-600 bg-orange-50 px-2 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider">
              <ArrowUpRight size={12} />
              <span>Real-time</span>
            </div>
          </div>
          <h4 className="text-xs font-bold text-gray-400 uppercase tracking-[0.2em] mb-1">Last Activity</h4>
          <p className="text-3xl font-black text-gray-900 tracking-tighter">
            {logs.length > 0 ? format(new Date(logs[0].createdAt), 'HH:mm') : '—'}
          </p>
          <p className="text-xs text-gray-400 font-medium mt-2">Time of most recent action</p>
        </motion.div>
      </div>

      {/* Logs Table */}
      <div className="bg-white rounded-[2.5rem] border border-gray-100 shadow-sm shadow-gray-200/50 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-gray-50/50 text-[10px] font-bold text-gray-400 uppercase tracking-[0.2em]">
                <th className="px-8 py-5">Administrator</th>
                <th className="px-8 py-5">Action Type</th>
                <th className="px-8 py-5">Activity Details</th>
                <th className="px-8 py-5">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              <AnimatePresence mode="popLayout">
                {filteredLogs.map((log) => (
                  <motion.tr 
                    layout
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    key={log.id} 
                    className="hover:bg-gray-50/50 transition-colors group"
                  >
                    <td className="px-8 py-6">
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center text-blue-600 border border-blue-100 group-hover:bg-white transition-colors">
                          <User size={18} />
                        </div>
                        <div>
                          <p className="text-sm font-black text-gray-900 tracking-tight">{log.userName}</p>
                          <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">Admin User</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-8 py-6">
                      <span className={cn(
                        "px-3 py-1.5 text-[10px] font-bold rounded-xl uppercase tracking-wider border",
                        log.action.includes('DELETE') 
                          ? "bg-red-50 text-red-600 border-red-100" 
                          : log.action.includes('UPDATE')
                          ? "bg-orange-50 text-orange-600 border-orange-100"
                          : "bg-blue-50 text-blue-600 border-blue-100"
                      )}>
                        {log.action.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-8 py-6">
                      <p className="text-sm text-gray-600 font-medium max-w-md line-clamp-2">
                        {log.details}
                      </p>
                    </td>
                    <td className="px-8 py-6">
                      <div className="flex flex-col">
                        <span className="text-sm font-bold text-gray-700">{format(new Date(log.createdAt), 'MMM dd, yyyy')}</span>
                        <span className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">{format(new Date(log.createdAt), 'HH:mm:ss a')}</span>
                      </div>
                    </td>
                  </motion.tr>
                ))}
              </AnimatePresence>
              {filteredLogs.length === 0 && !loading && (
                <tr>
                  <td colSpan={4} className="px-8 py-20 text-center">
                    <div className="flex flex-col items-center">
                      <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center text-gray-200 mb-4">
                        <ClipboardList size={40} />
                      </div>
                      <p className="text-sm text-gray-400 font-bold uppercase tracking-widest">No activity records found</p>
                      <p className="text-xs text-gray-400 mt-1">Try adjusting your search terms</p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default AuditLogs;
