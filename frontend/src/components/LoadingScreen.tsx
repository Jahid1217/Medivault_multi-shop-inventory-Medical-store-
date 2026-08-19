// ============================================================
// LoadingScreen — Full-Spinner Loading Indicator
// ============================================================
// Shown during initial data fetches and page transitions.
// Supports two modes:
//   - Full-screen (default): covers entire viewport, used during auth check
//   - Compact (inline): fits within the page layout, used during data fetches
//
// Used by: App.tsx (auth loading), POS, Inventory, Sales, Customers,
//          Employees, AuditLogs, Deliveries, Dashboard
// ============================================================

import React from 'react';
import { Loader2, Package } from 'lucide-react';

interface LoadingScreenProps {
  title?: string;    // Main heading (e.g., "Loading workspace")
  message?: string;  // Subtitle description
  compact?: boolean; // If true, renders inline instead of full-screen (for POS, Inventory)
}

const LoadingScreen: React.FC<LoadingScreenProps> = ({
  title = 'Loading workspace',
  message = 'Preparing your pharmacy data...',
  compact = false,
}) => (
  <div className={compact ? 'flex min-h-[18rem] items-center justify-center' : 'flex min-h-screen items-center justify-center bg-[#F8FAFC] p-6'}>
    <div className="flex flex-col items-center text-center">
      <div className="relative mb-6">
        <div className="flex h-20 w-20 items-center justify-center rounded-[1.75rem] bg-white text-blue-600 shadow-2xl shadow-blue-100 ring-1 ring-slate-100">
          <Package size={34} strokeWidth={1.5} />
        </div>
        <div className="absolute -bottom-2 -right-2 flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-lg shadow-blue-200">
          <Loader2 size={18} className="animate-spin" />
        </div>
      </div>
      <h2 className="text-lg font-black tracking-tight text-slate-900">{title}</h2>
      <p className="mt-1 max-w-xs text-sm font-medium text-slate-500">{message}</p>
    </div>
  </div>
);

export default LoadingScreen;
