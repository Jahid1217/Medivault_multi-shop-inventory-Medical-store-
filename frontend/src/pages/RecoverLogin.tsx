import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, Loader2, Package, ShieldCheck } from 'lucide-react';
import { motion } from 'motion/react';
import { useAuth } from '../components/AuthContext';

const RecoverLogin: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { loginWithRecoveryToken } = useAuth();
  const [error, setError] = useState('');

  useEffect(() => {
    const token = searchParams.get('token');
    if (!token) {
      setError('Recovery link is invalid.');
      return;
    }

    loginWithRecoveryToken(token)
      .then(() => navigate('/change-password-required', { replace: true }))
      .catch((err: any) => setError(err.message || 'Recovery link could not be used.'));
  }, [loginWithRecoveryToken, navigate, searchParams]);

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 font-sans selection:bg-blue-100 selection:text-blue-900">
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-12 px-10 shadow-[0_20px_50px_rgba(0,0,0,0.05)] rounded-[2.5rem] border border-slate-100/50 text-center">
          <div className="mx-auto h-20 w-20 bg-gradient-to-br from-blue-600 to-indigo-700 rounded-[2rem] flex items-center justify-center text-white mb-6 shadow-2xl shadow-blue-200">
            <Package size={40} strokeWidth={1.5} />
          </div>

          {error ? (
            <>
              <AlertCircle size={36} className="mx-auto text-rose-500 mb-4" />
              <h1 className="text-2xl font-black text-slate-900 tracking-tight">Recovery Link Failed</h1>
              <p className="text-sm font-semibold text-slate-500 mt-3">{error}</p>
              <Link to="/forgot-password" className="mt-8 inline-flex items-center justify-center w-full py-4 px-6 bg-blue-600 hover:bg-blue-700 text-white rounded-[1.25rem] font-bold transition-all">
                Request New Link
              </Link>
            </>
          ) : (
            <>
              <ShieldCheck size={36} className="mx-auto text-blue-600 mb-4" />
              <h1 className="text-2xl font-black text-slate-900 tracking-tight">Checking Recovery Link</h1>
              <p className="text-sm font-semibold text-slate-500 mt-3">This link can only be used once.</p>
              <Loader2 className="mx-auto mt-8 animate-spin text-blue-600" size={28} />
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
};

export default RecoverLogin;
