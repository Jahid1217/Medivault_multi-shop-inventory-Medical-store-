import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Loader2, Mail, Package, ShieldCheck } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { api } from '../lib/apiClient';
import { useToast } from '../components/ToastContext';

const ForgotPassword: React.FC = () => {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const { showToast } = useToast();

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((seconds) => Math.max(0, seconds - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setMessage('');
    try {
      const data = await api.post<{ message: string; resendAfterSeconds?: number }>('/auth/forgot-password', { email });
      setMessage(data.message);
      setCooldown(data.resendAfterSeconds || 60);
      showToast({ type: 'success', title: 'Recovery request received', message: data.message });
    } catch (error: any) {
      const errorMessage = error.message || 'Could not process the recovery request.';
      if (error.retryAfterSeconds) {
        setCooldown(error.retryAfterSeconds);
      }
      showToast({ type: 'error', title: 'Recovery failed', message: errorMessage });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 font-sans selection:bg-blue-100 selection:text-blue-900">
      <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} className="sm:mx-auto sm:w-full sm:max-w-md text-center mb-8">
        <div className="mx-auto h-20 w-20 bg-gradient-to-br from-blue-600 to-indigo-700 rounded-[2rem] flex items-center justify-center text-white mb-6 shadow-2xl shadow-blue-200">
          <Package size={40} strokeWidth={1.5} />
        </div>
        <h2 className="text-5xl font-black text-slate-900 tracking-tight mb-3">MediVault</h2>
        <p className="text-slate-500 font-medium text-lg">Recover account access</p>
      </motion.div>

      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-12 px-10 shadow-[0_20px_50px_rgba(0,0,0,0.05)] rounded-[2.5rem] border border-slate-100/50">
          <form className="space-y-7" onSubmit={handleSubmit}>
            <AnimatePresence mode="wait">
              {message && (
                <motion.div initial={{ opacity: 0, height: 0, y: -10 }} animate={{ opacity: 1, height: 'auto', y: 0 }} exit={{ opacity: 0, height: 0, y: -10 }} className="bg-green-50 border-l-4 border-green-500 p-4 rounded-r-2xl text-sm text-green-700 font-medium flex items-start gap-3">
                  <ShieldCheck size={18} className="text-green-500 mt-0.5" />
                  <span>{message}</span>
                </motion.div>
              )}
            </AnimatePresence>

            <div className="space-y-2">
              <label className="text-[11px] font-bold text-slate-400 uppercase tracking-[0.2em] ml-1">Email Address</label>
              <div className="relative group">
                <div className="absolute inset-y-0 left-0 pl-5 flex items-center pointer-events-none text-slate-400 group-focus-within:text-blue-600 transition-colors">
                  <Mail size={20} strokeWidth={1.5} />
                </div>
                <input
                  id="forgot-password-email"
                  type="email"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="block w-full pl-14 pr-5 py-4 bg-slate-50 border-2 border-transparent rounded-[1.25rem] focus:bg-white focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all text-slate-900 font-semibold placeholder:text-slate-300"
                  placeholder="admin@medivault.com"
                />
              </div>
            </div>

            <button type="submit" disabled={loading || cooldown > 0} className="w-full flex items-center justify-center gap-3 py-4 px-6 bg-blue-600 hover:bg-blue-700 text-white rounded-[1.25rem] font-bold shadow-xl shadow-blue-200/50 transition-all disabled:opacity-50 disabled:cursor-not-allowed">
              {loading ? <Loader2 className="animate-spin" size={22} /> : <Mail size={20} />}
              {cooldown > 0 ? `Send Again in ${cooldown}s` : 'Send Recovery Link'}
            </button>
          </form>

          <Link to="/login" className="mt-8 inline-flex items-center justify-center gap-2 w-full py-4 px-6 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-[1.25rem] font-bold transition-all border-2 border-slate-100 hover:border-slate-200">
            <ArrowLeft size={18} />
            Back to Sign In
          </Link>
        </div>
      </motion.div>
    </div>
  );
};

export default ForgotPassword;
