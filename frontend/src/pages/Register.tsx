// ============================================================
// Register — New Shop & Admin Account Creation
// ============================================================
// Public page for new pharmacy owners to create an account.
// Creates both a new shop and an admin user in one request.
//
// Form fields:
//   - Full Name (required) — admin's display name
//   - Pharmacy Name (required) — name of the new shop
//   - Email Address (required) — login credential
//   - Password (required, min 6 chars) — login credential
//
// On success:
//   - Stores JWT token from response
//   - Shows success toast
//   - Reloads page to initialize full app state
//
// API: POST /auth/register { name, email, password, shopName }
// ============================================================

import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, setToken } from '../lib/apiClient';
import { Package, Mail, Lock, User, Store, Loader2, ArrowRight, ShieldCheck, Eye, EyeOff } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useToast } from '../components/ToastContext';

const Register: React.FC = () => {
  // --------------------------------------------------------------
  // State
  // --------------------------------------------------------------
  const [email, setEmail] = useState('');              // Email input
  const [password, setPassword] = useState('');        // Password input
  const [name, setName] = useState('');                // Full name input
  const [shopName, setShopName] = useState('');        // Pharmacy name input
  const [loading, setLoading] = useState(false);       // Submission loading
  const [error, setError] = useState('');              // Error message display
  const [showPassword, setShowPassword] = useState(false); // Password visibility toggle
  const { showToast } = useToast();                    // Toast notifications
  const navigate = useNavigate();                      // React Router navigation

  /**
   * Handles registration form submission.
   * Creates a new shop + admin account, stores JWT, then reloads.
   * The page reload is needed to initialize the full app state (shop data, etc.).
   */
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const data = await api.post<{ token: string }>('/auth/register', {
        name,
        email,
        password,
        shopName,
      });
      setToken(data.token);
      showToast({ type: 'success', title: 'Account created', message: 'Your pharmacy workspace is ready.' });
      navigate('/');
      window.location.reload();
    } catch (err: any) {
      const message = err.message || 'Please review your details and try again.';
      setError(message);
      showToast({ type: 'error', title: 'Registration failed', message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 font-sans selection:bg-blue-100 selection:text-blue-900">
      <motion.div 
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        className="sm:mx-auto sm:w-full sm:max-w-md text-center mb-8"
      >
        <div className="mx-auto h-20 w-20 bg-gradient-to-br from-blue-600 to-indigo-700 rounded-[2rem] flex items-center justify-center text-white mb-6 shadow-2xl shadow-blue-200 transform hover:rotate-3 transition-transform duration-300">
          <Package size={40} strokeWidth={1.5} />
        </div>
        <h2 className="text-5xl font-black text-slate-900 tracking-tight mb-3">MediVault</h2>
        <p className="text-slate-500 font-medium text-lg">
          Join the professional network
        </p>
      </motion.div>

      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5, delay: 0.1 }}
        className="sm:mx-auto sm:w-full sm:max-w-md"
      >
        <div className="bg-white py-12 px-10 shadow-[0_20px_50px_rgba(0,0,0,0.05)] rounded-[2.5rem] border border-slate-100/50 backdrop-blur-sm">
          <form className="space-y-6" onSubmit={handleRegister}>
            <AnimatePresence mode="wait">
              {error && (
                <motion.div 
                  initial={{ opacity: 0, height: 0, y: -10 }}
                  animate={{ opacity: 1, height: 'auto', y: 0 }}
                  exit={{ opacity: 0, height: 0, y: -10 }}
                  className="bg-rose-50 border-l-4 border-rose-500 p-4 rounded-r-2xl text-sm text-rose-700 font-medium flex items-start gap-3"
                >
                  <div className="mt-0.5">
                    <ShieldCheck size={18} className="text-rose-500" />
                  </div>
                  <div>
                    <span className="font-bold block mb-0.5">Registration Error</span>
                    {error}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            
            <div className="grid grid-cols-1 gap-6">
              <div className="space-y-2">
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-[0.2em] ml-1">Full Name</label>
                <div className="relative group">
                  <div className="absolute inset-y-0 left-0 pl-5 flex items-center pointer-events-none text-slate-400 group-focus-within:text-blue-600 transition-colors">
                    <User size={20} strokeWidth={1.5} />
                  </div>
                  <input
                    id="register-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="block w-full pl-14 pr-5 py-4 bg-slate-50 border-2 border-transparent rounded-[1.25rem] focus:bg-white focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all text-slate-900 font-semibold placeholder:text-slate-300"
                    placeholder="John Doe"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-[0.2em] ml-1">Pharmacy Name</label>
                <div className="relative group">
                  <div className="absolute inset-y-0 left-0 pl-5 flex items-center pointer-events-none text-slate-400 group-focus-within:text-blue-600 transition-colors">
                    <Store size={20} strokeWidth={1.5} />
                  </div>
                  <input
                    id="register-shop"
                    type="text"
                    required
                    value={shopName}
                    onChange={(e) => setShopName(e.target.value)}
                    className="block w-full pl-14 pr-5 py-4 bg-slate-50 border-2 border-transparent rounded-[1.25rem] focus:bg-white focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all text-slate-900 font-semibold placeholder:text-slate-300"
                    placeholder="City Care Pharmacy"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-[0.2em] ml-1">Email Address</label>
                <div className="relative group">
                  <div className="absolute inset-y-0 left-0 pl-5 flex items-center pointer-events-none text-slate-400 group-focus-within:text-blue-600 transition-colors">
                    <Mail size={20} strokeWidth={1.5} />
                  </div>
                  <input
                    id="register-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="block w-full pl-14 pr-5 py-4 bg-slate-50 border-2 border-transparent rounded-[1.25rem] focus:bg-white focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all text-slate-900 font-semibold placeholder:text-slate-300"
                    placeholder="admin@medivault.com"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-[0.2em] ml-1">Password</label>
                <div className="relative group">
                  <div className="absolute inset-y-0 left-0 pl-5 flex items-center pointer-events-none text-slate-400 group-focus-within:text-blue-600 transition-colors">
                    <Lock size={20} strokeWidth={1.5} />
                  </div>
                  <input
                    id="register-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="block w-full pl-14 pr-14 py-4 bg-slate-50 border-2 border-transparent rounded-[1.25rem] focus:bg-white focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all text-slate-900 font-semibold placeholder:text-slate-300"
                    placeholder="••••••••"
                    minLength={6}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    className="absolute inset-y-0 right-0 pr-5 flex items-center text-slate-400 hover:text-blue-600 focus:outline-none focus:text-blue-600"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={20} strokeWidth={1.8} /> : <Eye size={20} strokeWidth={1.8} />}
                  </button>
                </div>
              </div>
            </div>

            <motion.button
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.98 }}
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-3 py-4.5 px-6 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-[1.25rem] font-bold shadow-xl shadow-blue-200/50 transition-all disabled:opacity-50 disabled:cursor-not-allowed group relative overflow-hidden mt-4"
            >
              <div className="absolute inset-0 bg-white/10 opacity-0 group-hover:opacity-100 transition-opacity" />
              {loading ? (
                <Loader2 className="animate-spin" size={22} />
              ) : (
                <>
                  <span className="text-lg">Create Account</span>
                  <ArrowRight size={20} className="group-hover:translate-x-1 transition-transform" />
                </>
              )}
            </motion.button>
          </form>

          <div className="mt-12 pt-8 border-t border-slate-100">
            <div className="text-center">
              <p className="text-sm text-slate-400 mb-5 font-medium">Already have an account?</p>
              <Link
                to="/login"
                className="inline-flex items-center justify-center w-full py-4 px-6 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-[1.25rem] font-bold transition-all border-2 border-slate-100 hover:border-slate-200 group"
              >
                Sign in to your account
                <ArrowRight size={18} className="ml-2 opacity-0 group-hover:opacity-100 group-hover:translate-x-1 transition-all" />
              </Link>
            </div>
          </div>
        </div>
        
        <motion.p 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.5 }}
          className="mt-10 text-center text-[10px] text-slate-400 font-bold uppercase tracking-[0.3em]"
        >
          &copy; 2026 MediVault Systems &bull; Secure Infrastructure
        </motion.p>
      </motion.div>
    </div>
  );
};

export default Register;
