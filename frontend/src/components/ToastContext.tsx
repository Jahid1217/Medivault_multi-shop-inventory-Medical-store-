// ============================================================
// ToastContext — Global Notification Toasts
// ============================================================
// Provides a showToast() function available to any component.
// Toasts auto-dismiss after 4.5 seconds.
// Supports three types: success (green), error (red), info (blue).
//
// Usage:
//   const { showToast } = useToast();
//   showToast({ type: 'success', title: 'Saved!', message: 'Medicine added.' });
// ============================================================

import React, { createContext, useContext, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '../lib/utils';

type ToastType = 'success' | 'error' | 'info';

interface Toast {
  id: number;      // Unique ID for animation key and auto-removal
  type: ToastType;
  title: string;
  message?: string;
}

interface ToastContextType {
  showToast: (toast: Omit<Toast, 'id'>) => void;
}

const ToastContext = createContext<ToastContextType>({ showToast: () => {} });

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<Toast[]>([]);

  /** Adds a toast to the stack and schedules auto-removal after 4.5s */
  const showToast = (toast: Omit<Toast, 'id'>) => {
    const id = Date.now() + Math.random();
    setToasts((current) => [...current, { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((current) => current.filter((item) => item.id !== id));
    }, 4500);
  };

  const value = useMemo(() => ({ showToast }), []);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="fixed right-4 top-4 z-[200] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-3 sm:right-6 sm:top-6">
        <AnimatePresence>
          {toasts.map((toast) => {
            const Icon = toast.type === 'success' ? CheckCircle2 : toast.type === 'error' ? AlertCircle : Info;
            return (
              <motion.div
                key={toast.id}
                initial={{ opacity: 0, x: 24, scale: 0.98 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 24, scale: 0.98 }}
                className={cn(
                  'flex items-start gap-3 rounded-2xl border bg-white p-4 shadow-2xl shadow-slate-200/70',
                  toast.type === 'success' && 'border-green-100',
                  toast.type === 'error' && 'border-rose-100',
                  toast.type === 'info' && 'border-blue-100'
                )}
                role="status"
                aria-live="polite"
              >
                <div
                  className={cn(
                    'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl',
                    toast.type === 'success' && 'bg-green-50 text-green-600',
                    toast.type === 'error' && 'bg-rose-50 text-rose-600',
                    toast.type === 'info' && 'bg-blue-50 text-blue-600'
                  )}
                >
                  <Icon size={18} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-black text-slate-900">{toast.title}</p>
                  {toast.message && <p className="mt-0.5 text-sm font-medium leading-5 text-slate-500">{toast.message}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => setToasts((current) => current.filter((item) => item.id !== toast.id))}
                  className="rounded-lg p-1 text-slate-300 transition-colors hover:bg-slate-50 hover:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                  aria-label="Dismiss notification"
                >
                  <X size={16} />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
};

export const useToast = () => useContext(ToastContext);
