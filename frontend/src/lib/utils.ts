// ============================================================
// Utility Functions
// ============================================================

import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * Merges Tailwind CSS class names with conflict resolution.
 * Combines clsx (conditional classes) with tailwind-merge (deduplication).
 * Usage: cn('px-4', isActive && 'bg-blue-600', 'px-8') → 'px-8 bg-blue-600'
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Formats a number as Bangladeshi Taka currency.
 * Uses Intl.NumberFormat with 'en-BD' locale and replaces the currency code with ৳.
 * Example: formatCurrency(1234.5) → "৳1,234.50"
 */
export function formatCurrency(amount: number) {
  return new Intl.NumberFormat('en-BD', {
    style: 'currency',
    currency: 'BDT',
    minimumFractionDigits: 2,
  }).format(amount).replace('BDT', '৳');
}
