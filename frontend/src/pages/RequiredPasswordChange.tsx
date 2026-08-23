import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Key, Loader2, Lock, Package, ShieldCheck } from 'lucide-react';
import { motion } from 'motion/react';
import { api } from '../lib/apiClient';
import { useAuth } from '../components/AuthContext';
import { useToast } from '../components/ToastContext';

const RequiredPasswordChange: React.FC = () => {
  const [passwordData, setPasswordData] = useState({ newPassword: '', confirmPassword: '' });
  const [loading, setLoading] = useState(false);
  const { refreshProfile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (passwordData.newPassword.length < 8) {
      showToast({ type: 'error', title: 'Password too short', message: 'New password must be at least 8 characters.' });
      return;
    }
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      showToast({ type: 'error', title: 'Passwords do not match', message: 'Confirm password must match the new password.' });
      return;
    }

    setLoading(true);
    try {
      await api.put('/auth/change-password', passwordData);
      await refreshProfile();
      showToast({ type: 'success', title: 'Password changed', message: 'You can now use MediVault normally.' });
      navigate('/', { replace: true });
    } catch (error: any) {
      showToast({ type: 'error', title: 'Could not change password', message: error.message || 'Please try again.' });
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
        <h2 className="text-4xl font-black text-slate-900 tracking-tight mb-3">Change Password</h2>
        <p className="text-slate-500 font-medium text-lg">Required before continuing</p>
      </motion.div>

      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-12 px-10 shadow-[0_20px_50px_rgba(0,0,0,0.05)] rounded-[2.5rem] border border-slate-100/50">
          <div className="mb-8 bg-blue-50 border-l-4 border-blue-500 p-4 rounded-r-2xl text-sm text-blue-700 font-medium flex items-start gap-3">
            <ShieldCheck size={18} className="text-blue-500 mt-0.5" />
            <span>Your recovery session is restricted until this password change succeeds.</span>
          </div>

          <form className="space-y-6" onSubmit={handleSubmit}>
            {[
              ['newPassword', 'New Password'],
              ['confirmPassword', 'Confirm New Password'],
            ].map(([field, label]) => (
              <div className="space-y-2" key={field}>
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-[0.2em] ml-1">{label}</label>
                <div className="relative group">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-600 transition-colors" size={18} />
                  <input
                    type="password"
                    required
                    value={(passwordData as any)[field]}
                    onChange={(event) => setPasswordData({ ...passwordData, [field]: event.target.value })}
                    className="w-full pl-12 pr-5 py-4 bg-slate-50 border-2 border-transparent rounded-[1.25rem] focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all text-slate-900 font-semibold placeholder:text-slate-300"
                  />
                </div>
              </div>
            ))}

            <button type="submit" disabled={loading} className="w-full flex items-center justify-center gap-3 py-4 px-6 bg-blue-600 hover:bg-blue-700 text-white rounded-[1.25rem] font-bold shadow-xl shadow-blue-200/50 transition-all disabled:opacity-50 disabled:cursor-not-allowed">
              {loading ? <Loader2 className="animate-spin" size={22} /> : <Key size={20} />}
              Save Password
            </button>
          </form>
        </div>
      </motion.div>
    </div>
  );
};

export default RequiredPasswordChange;
