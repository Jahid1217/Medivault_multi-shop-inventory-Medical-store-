// ============================================================
// Login — Email/Password Authentication Page
// ============================================================
// Public page for existing users to sign in.
// Features:
//   - Email and password form fields with show/hide toggle
//   - Error display for invalid credentials
//   - Loading state during authentication
//   - Redirects to / on successful login
//   - Link to registration page for new users
//
// Calls AuthContext.login() which handles token storage and API call.
// ============================================================

import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../components/AuthContext';
import { Package, Mail, Lock, Loader2, ArrowRight, ShieldCheck, Eye, EyeOff } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useToast } from '../components/ToastContext';

const Login: React.FC = () => {
  // --------------------------------------------------------------
  // State
  // --------------------------------------------------------------
  const [email, setEmail] = useState('');              // Email input
  const [password, setPassword] = useState('');        // Password input
  const [loading, setLoading] = useState(false);       // Submission loading
  const [error, setError] = useState('');              // Error message display
  const [showPassword, setShowPassword] = useState(false); // Password visibility toggle
  const { login } = useAuth();                         // Auth context login function
  const { showToast } = useToast();                    // Toast notifications
  const navigate = useNavigate();                      // React Router navigation

  /**
   * Handles login form submission.
   * On success: stores JWT, shows success toast, navigates to dashboard.
   * On failure: displays error message and shows error toast.
   */
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await login(email, password);
      showToast({ type: 'success', title: 'Signed in successfully', message: 'Welcome back to MediVault.' });
      navigate('/');
    } catch (err: any) {
      const message = err.message || 'Please check your email and password, then try again.';
      setError(message);
      showToast({ type: 'error', title: 'Sign in failed', message });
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
          Professional Pharmacy Management
        </p>
      </motion.div>

      <motion.div 
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5, delay: 0.1 }}
        className="sm:mx-auto sm:w-full sm:max-w-md"
      >
        <div className="bg-white py-12 px-10 shadow-[0_20px_50px_rgba(0,0,0,0.05)] rounded-[2.5rem] border border-slate-100/50 backdrop-blur-sm">
          <form className="space-y-7" onSubmit={handleLogin}>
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
                    <span className="font-bold block mb-0.5">Authentication Error</span>
                    {error}
                  </div>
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
                  id="login-email"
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
              <div className="flex items-center justify-between ml-1">
                <label className="text-[11px] font-bold text-slate-400 uppercase tracking-[0.2em]">Password</label>
                <Link to="/forgot-password" className="text-[11px] font-bold text-blue-600 uppercase tracking-[0.16em] hover:text-blue-700">
                  Forgot?
                </Link>
              </div>
              <div className="relative group">
                <div className="absolute inset-y-0 left-0 pl-5 flex items-center pointer-events-none text-slate-400 group-focus-within:text-blue-600 transition-colors">
                  <Lock size={20} strokeWidth={1.5} />
                </div>
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="block w-full pl-14 pr-14 py-4 bg-slate-50 border-2 border-transparent rounded-[1.25rem] focus:bg-white focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all text-slate-900 font-semibold placeholder:text-slate-300"
                  placeholder="••••••••"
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

            <motion.button
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.98 }}
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-3 py-4.5 px-6 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-[1.25rem] font-bold shadow-xl shadow-blue-200/50 transition-all disabled:opacity-50 disabled:cursor-not-allowed group relative overflow-hidden"
            >
              <div className="absolute inset-0 bg-white/10 opacity-0 group-hover:opacity-100 transition-opacity" />
              {loading ? (
                <Loader2 className="animate-spin" size={22} />
              ) : (
                <>
                  <span className="text-lg">Sign In</span>
                  <ArrowRight size={20} className="group-hover:translate-x-1 transition-transform" />
                </>
              )}
            </motion.button>
          </form>

          <div className="mt-12 pt-8 border-t border-slate-100">
            <div className="text-center">
              <p className="text-sm text-slate-400 mb-5 font-medium">Don't have an account yet?</p>
              <Link
                to="/register"
                className="inline-flex items-center justify-center w-full py-4 px-6 bg-slate-50 hover:bg-slate-100 text-slate-700 rounded-[1.25rem] font-bold transition-all border-2 border-slate-100 hover:border-slate-200 group"
              >
                Register your pharmacy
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

export default Login;
