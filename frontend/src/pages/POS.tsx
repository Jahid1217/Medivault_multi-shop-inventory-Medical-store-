// ============================================================
// POS (Point of Sale) — Checkout Interface
// ============================================================
// The main sales terminal where cashiers process transactions.
// Features:
//   - Medicine catalog with search and barcode scanning
//   - Grid/Row view toggle (persisted in localStorage)
//   - Cart with quantity controls (+/- buttons and direct input)
//   - Customer info with auto-lookup by phone
//   - Payment method selection (Cash, bKash, Nagad, Card)
//   - Checkout with stock validation and profit calculation
//   - PDF receipt generation
//
// Layout:
//   Left panel:  Medicine catalog (search + grid/row list)
//   Right panel: Order Summary (cart, customer info, payment, checkout)
//   Mobile: Cart is hidden behind a floating button, opens as overlay
// ============================================================

import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../components/AuthContext';
import { api } from '../lib/apiClient';
import { Medicine, SaleItem, Customer } from '../types';
import {
  Search, ShoppingCart, Trash2, Plus, Minus, User, Printer, CheckCircle,
  Loader2, Package, X, Scan, Phone, CreditCard, Receipt, LayoutGrid, List, Percent, BadgeDollarSign, ArrowLeft
} from 'lucide-react';
import { formatCurrency, cn } from '../lib/utils';
import jsPDF from 'jspdf';
import { Html5QrcodeScanner } from 'html5-qrcode';
import { isBefore } from 'date-fns';
import { motion, AnimatePresence } from 'motion/react';
import { useToast } from '../components/ToastContext';
import LoadingScreen from '../components/LoadingScreen';

const digitsOnly = (value: string) => value.replace(/\D/g, '');
const customerNameCharsOnly = (value: string) => value.replace(/[^\p{L}\s'.-]/gu, '');
const receiptCurrency = (amount: number) => `Tk ${amount.toFixed(2)}`;
const roundMoney = (amount: number) => Math.round(amount * 100) / 100;
const discountAmountFor = (base: number, type: 'percent' | 'fixed' = 'fixed', value = 0) => {
  const safeValue = Number.isFinite(value) ? Math.max(0, value) : 0;
  const discount = type === 'percent' ? base * Math.min(safeValue, 100) / 100 : Math.min(safeValue, base);
  return roundMoney(discount);
};

const POS: React.FC = () => {
  const { shop, user, refreshProfile } = useAuth();
  const { showToast } = useToast();

  // --------------------------------------------------------------
  // State
  // --------------------------------------------------------------
  const [medicines, setMedicines] = useState<Medicine[]>([]);   // All available medicines
  const [searchTerm, setSearchTerm] = useState('');              // Search/filter text
  const [cart, setCart] = useState<SaleItem[]>([]);              // Current cart items
  const [loading, setLoading] = useState(false);                 // Checkout in progress
  const [dataLoading, setDataLoading] = useState(true);          // Initial data fetch
  const [success, setSuccess] = useState(false);                 // Checkout completed
  const [customerName, setCustomerName] = useState('');          // Optional customer name
  const [customerPhone, setCustomerPhone] = useState('');        // Optional customer phone
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'bkash' | 'nogod' | 'card' | ''>('');
  const [isScannerOpen, setIsScannerOpen] = useState(false);    // Barcode scanner modal
  const [showPrintModal, setShowPrintModal] = useState(false);   // Post-checkout print dialog
  const [customers, setCustomers] = useState<Customer[]>([]);    // Customer directory (for phone lookup)
  const [isCartOpen, setIsCartOpen] = useState(false);           // Mobile cart overlay
  const [taxInput, setTaxInput] = useState('0');                 // Shop-wide tax percentage
  const [orderDiscountType, setOrderDiscountType] = useState<'percent' | 'fixed'>('fixed');
  const [orderDiscountValue, setOrderDiscountValue] = useState(0);
  const [cashPaidAmount, setCashPaidAmount] = useState('');
  const [paymentMobileNumber, setPaymentMobileNumber] = useState('');
  const [paymentTransactionId, setPaymentTransactionId] = useState('');
  const [cardTid, setCardTid] = useState('');
  const [cardLast4, setCardLast4] = useState('');
  // Grid vs Row view, persisted in localStorage
  const [viewMode, setViewMode] = useState<'grid' | 'row'>(() => {
    try { return (localStorage.getItem('pos-view-mode') as 'grid' | 'row') || 'grid'; } catch { return 'grid'; }
  });
  const receiptRef = useRef<HTMLDivElement>(null);  // Ref for PDF receipt generation
  const matchedCustomer = customerPhone ? customers.find(c => c.phone === customerPhone) || null : null;
  const canEditCustomerName = user?.role === 'admin' && !matchedCustomer;
  const isAdmin = user?.role === 'admin';

  // --------------------------------------------------------------
  // PDF Receipt Generation
  // --------------------------------------------------------------
  /**
   * Generates the receipt directly with jsPDF.
   * This avoids DOM screenshot rendering, which is fragile with modern CSS colors.
   */
  const handlePrint = async () => {
    try {
      const pageHeight = Math.max(140, 92 + cart.length * 12);
      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [80, pageHeight] });
      const pageWidth = pdf.internal.pageSize.getWidth();
      const margin = 6;
      let y = 10;

      const center = (text: string, size = 10, style: 'normal' | 'bold' = 'normal') => {
        pdf.setFont('helvetica', style);
        pdf.setFontSize(size);
        pdf.text(text, pageWidth / 2, y, { align: 'center' });
        y += size * 0.42 + 2;
      };

      const row = (label: string, value: string, size = 8, style: 'normal' | 'bold' = 'normal') => {
        pdf.setFont('helvetica', style);
        pdf.setFontSize(size);
        pdf.text(label, margin, y);
        pdf.text(value, pageWidth - margin, y, { align: 'right' });
        y += size * 0.42 + 1.8;
      };

      const divider = (dashed = false) => {
        pdf.setDrawColor(180);
        pdf.setLineWidth(0.2);
        if (dashed) pdf.setLineDashPattern([1.2, 1.2], 0);
        pdf.line(margin, y, pageWidth - margin, y);
        if (dashed) pdf.setLineDashPattern([], 0);
        y += 4;
      };

      pdf.setTextColor(0);
      center(shop?.name || 'MediVault', 13, 'bold');
      center(shop?.address || 'Pharmacy Management System', 7);
      center(`Phone: ${customerPhone || 'N/A'}`, 7);
      divider();

      row('Date:', new Date().toLocaleString(), 7);
      row('Cashier:', user?.name || 'N/A', 7);
      row('Customer:', customerName || 'Guest', 7);
      row('Payment:', paymentMethod.toUpperCase(), 7);
      if (paymentMethod === 'cash') {
        row('Paid:', receiptCurrency(customerPaidAmount), 7);
        row('Change:', receiptCurrency(cashChangeAmount), 7);
      }
      if (paymentMethod === 'bkash' || paymentMethod === 'nogod') {
        row('Mobile:', paymentMobileNumber, 7);
        row('Txn ID:', paymentTransactionId, 7);
      }
      if (paymentMethod === 'card') {
        row('TID:', cardTid, 7);
        row('Card:', `**** ${cardLast4}`, 7);
      }
      divider();

      row('Item', 'Qty   Net', 7, 'bold');
      divider();
      for (const item of cartWithDiscounts) {
        const lines = pdf.splitTextToSize(item.name, 42);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(7);
        pdf.text(lines, margin, y);
        pdf.text(String(item.quantity), pageWidth - 24, y, { align: 'right' });
        pdf.text(receiptCurrency(item.lineTotal || 0), pageWidth - margin, y, { align: 'right' });
        y += Math.max(lines.length * 3.5, 5);
      }

      divider(true);
      row('Subtotal', receiptCurrency(subtotal), 9, 'bold');
      if (productDiscountAmount > 0) row('Product Discount', `-${receiptCurrency(productDiscountAmount)}`, 8);
      if (orderDiscountAmount > 0) row(`Order Discount (${orderDiscountType === 'percent' ? `${orderDiscountValue}%` : 'Fixed'})`, `-${receiptCurrency(orderDiscountAmount)}`, 8);
      if (totalDiscountAmount > 0) row('Discounted Subtotal', receiptCurrency(discountedSubtotal), 8, 'bold');
      if (taxPercentage > 0) row(`Tax (${taxPercentage}%)`, receiptCurrency(taxAmount), 8);
      row('Total', receiptCurrency(total), 11, 'bold');
      y += 6;
      center('Thank you for your visit!', 8, 'bold');
      center('Medicines once sold cannot be returned.', 6);
      center('Powered by MediVault', 6);

      pdf.save(`receipt-${new Date().getTime()}.pdf`);
      return true;
    } catch (error) {
      console.error("PDF Generation error:", error);
      showToast({ type: 'error', title: 'Receipt could not be generated', message: 'Please try printing the receipt again.' });
      return false;
    }
  };

  // --------------------------------------------------------------
  // Data Loading
  // --------------------------------------------------------------
  // Fetch medicines and customers in parallel on mount
  useEffect(() => {
    Promise.all([
      api.get<Medicine[]>('/medicines').then(setMedicines),
      api.get<Customer[]>('/customers').then(setCustomers),
    ])
      .catch(() => showToast({ type: 'error', title: 'POS data could not load', message: 'Please refresh the page before starting checkout.' }))
      .finally(() => setDataLoading(false));
  }, []);

  useEffect(() => {
    if (!customerPhone) return;
    const existing = customers.find(c => c.phone === customerPhone);
    setCustomerName(existing ? existing.name : '');
  }, [customerPhone, customers]);

  useEffect(() => {
    setTaxInput(String(shop?.taxPercentage ?? 0));
  }, [shop?.taxPercentage]);

  useEffect(() => {
    setCashPaidAmount('');
    setPaymentMobileNumber('');
    setPaymentTransactionId('');
    setCardTid('');
    setCardLast4('');
  }, [paymentMethod]);

  // --------------------------------------------------------------
  // Customer Auto-Lookup
  // --------------------------------------------------------------
  /** When the phone number matches an existing customer, auto-fill their name */
  const handlePhoneChange = (phone: string) => {
    const sanitizedPhone = digitsOnly(phone);
    setCustomerPhone(sanitizedPhone);
    const existing = customers.find(c => c.phone === sanitizedPhone);
    setCustomerName(existing ? existing.name : '');
  };

  const handleCustomerNameChange = (name: string) => {
    if (!canEditCustomerName) return;
    setCustomerName(customerNameCharsOnly(name));
  };

  const handleTaxInputChange = (value: string) => {
    if (!isAdmin) return;
    const sanitized = value.replace(/[^\d.]/g, '');
    const [whole, ...decimalParts] = sanitized.split('.');
    const next = decimalParts.length > 0 ? `${whole}.${decimalParts.join('').slice(0, 2)}` : whole;
    setTaxInput(next);
  };

  const numericDiscountValue = (value: string, type: 'percent' | 'fixed', baseAmount: number) => {
    const sanitized = value.replace(/[^\d.]/g, '');
    const [whole, ...decimalParts] = sanitized.split('.');
    const parsed = Number(decimalParts.length > 0 ? `${whole}.${decimalParts.join('').slice(0, 2)}` : whole);
    if (!Number.isFinite(parsed)) return 0;
    return type === 'percent' ? Math.min(parsed, 100) : Math.min(parsed, baseAmount);
  };

  const saveTaxPercentage = async () => {
    if (!isAdmin) return true;
    const nextTax = taxInput.trim() === '' ? 0 : Number(taxInput);
    if (!Number.isFinite(nextTax) || nextTax < 0 || nextTax > 100) {
      setTaxInput(String(shop?.taxPercentage ?? 0));
      showToast({ type: 'error', title: 'Invalid tax', message: 'Tax must be a percentage between 0 and 100.' });
      return false;
    }

    const normalizedTax = Math.round(nextTax * 100) / 100;
    if (normalizedTax === Number(shop?.taxPercentage || 0)) {
      setTaxInput(String(normalizedTax));
      return true;
    }

    try {
      await api.put('/auth/shop/tax', { taxPercentage: normalizedTax });
      await refreshProfile();
      setTaxInput(String(normalizedTax));
      return true;
    } catch (error: any) {
      setTaxInput(String(shop?.taxPercentage ?? 0));
      showToast({ type: 'error', title: 'Tax could not be updated', message: error.message || 'Please try again.' });
      return false;
    }
  };

  // --------------------------------------------------------------
  // Cart Management
  // --------------------------------------------------------------
  /**
   * Adds a medicine to the cart, or increments its quantity if already present.
   * Prevents: adding expired medicines, exceeding available stock.
   */
  const addToCart = (medicine: Medicine) => {
    if (medicine.quantity <= 0) return;
    const isExpired = medicine.status === 'expired' || isBefore(new Date(medicine.expiryDate), new Date());
    if (isExpired) return;
    setCart(prev => {
      const existing = prev.find(item => item.medicineId === medicine.id);
      if (existing) {
        if (existing.quantity >= medicine.quantity) return prev;
        return prev.map(item => item.medicineId === medicine.id ? { ...item, quantity: item.quantity + 1 } : item);
      }
      return [...prev, { medicineId: medicine.id, name: medicine.name, quantity: 1, price: medicine.sellingPrice }];
    });
  };

  // --------------------------------------------------------------
  // Barcode Scanner
  // --------------------------------------------------------------
  // Initializes the Html5QrcodeScanner when the scanner modal opens.
  // The scanner uses the device camera to detect barcodes/QR codes.
  // On successful scan: matches barcode to medicine → adds to cart → closes scanner.
  useEffect(() => {
    let scanner: Html5QrcodeScanner | null = null;
    if (isScannerOpen) {
      const timer = setTimeout(() => {
        scanner = new Html5QrcodeScanner("reader", { fps: 10, qrbox: { width: 250, height: 250 } }, false);
        scanner.render((decodedText) => { handleBarcodeScan(decodedText); scanner?.clear().catch(err => console.error(err)); }, () => {});
      }, 100);
      return () => { clearTimeout(timer); if (scanner) scanner.clear().catch(err => console.error(err)); };
    }
  }, [isScannerOpen, medicines]);

/** Matches scanned barcode against medicine inventory and adds to cart */
  const handleBarcodeScan = (code: string) => {
    if (code) {
      const medicine = medicines.find(m => m.barcode === code);
      if (medicine) { addToCart(medicine); setIsScannerOpen(false); }
    }
  };

/** Increments/decrements cart item quantity. Respects min (1) and max (stock) bounds. */
  const updateCartQuantity = (medicineId: string, delta: number) => {
    setCart(prev => prev.map(item => {
      if (item.medicineId === medicineId) {
        const medicine = medicines.find(m => m.id === medicineId);
        const newQty = item.quantity + delta;
        if (newQty <= 0) return item;
        if (medicine && newQty > medicine.quantity) return item;
        return { ...item, quantity: newQty };
      }
      return item;
    }));
  };

/** Sets cart item quantity from direct text input. Clamps to available stock. */
  const setCartQuantity = (medicineId: string, raw: string) => {
    if (raw === '') {
      setCart(prev => prev.map(item =>
        item.medicineId === medicineId ? { ...item, quantity: 0 } : item
      ));
      return;
    }
    const qty = parseInt(raw, 10);
    if (!Number.isFinite(qty) || qty < 0) return;
    setCart(prev => prev.map(item => {
      if (item.medicineId !== medicineId) return item;
      const medicine = medicines.find(m => m.id === medicineId);
      const clamped = medicine ? Math.min(qty, medicine.quantity) : qty;
      return { ...item, quantity: clamped };
    }));
  };

/** Ensures quantity is at least 1 after the user finishes editing (on blur/Enter) */
  const commitCartQuantity = (medicineId: string) => {
    setCart(prev => prev.map(item => {
      if (item.medicineId !== medicineId) return item;
      if (item.quantity < 1) return { ...item, quantity: 1 };
      return item;
    }));
  };

  const updateItemDiscountType = (medicineId: string, discountType: 'percent' | 'fixed') => {
    setCart(prev => prev.map(item => {
      if (item.medicineId !== medicineId) return item;
      const lineOriginalTotal = item.price * item.quantity;
      return { ...item, discountType, discountValue: Math.min(item.discountValue || 0, discountType === 'percent' ? 100 : lineOriginalTotal) };
    }));
  };

  const updateItemDiscountValue = (medicineId: string, raw: string) => {
    setCart(prev => prev.map(item => {
      if (item.medicineId !== medicineId) return item;
      const discountType = item.discountType || 'fixed';
      return { ...item, discountType, discountValue: numericDiscountValue(raw, discountType, item.price * item.quantity) };
    }));
  };

  /** Removes an item from the cart entirely */
  const removeFromCart = (medicineId: string) => { setCart(prev => prev.filter(item => item.medicineId !== medicineId)); };

  /** Cart subtotal: sum of (unit price × quantity) for all items */
  const cartWithDiscounts = cart.map((item) => {
    const lineOriginalTotal = roundMoney(item.price * item.quantity);
    const discountType = item.discountType || 'fixed';
    const rawDiscountValue = item.discountValue || 0;
    const discountValue = discountType === 'percent' ? Math.min(rawDiscountValue, 100) : Math.min(rawDiscountValue, lineOriginalTotal);
    const discountAmount = discountAmountFor(lineOriginalTotal, discountType, discountValue);
    return { ...item, discountType, discountValue, discountAmount, lineTotal: roundMoney(lineOriginalTotal - discountAmount) };
  });
  const subtotal = roundMoney(cartWithDiscounts.reduce((sum, item) => sum + (item.price * item.quantity), 0));
  const productDiscountAmount = roundMoney(cartWithDiscounts.reduce((sum, item) => sum + (item.discountAmount || 0), 0));
  const afterProductDiscount = roundMoney(subtotal - productDiscountAmount);
  const orderDiscountAmount = discountAmountFor(afterProductDiscount, orderDiscountType, orderDiscountValue);
  const totalDiscountAmount = roundMoney(productDiscountAmount + orderDiscountAmount);
  const discountedSubtotal = roundMoney(afterProductDiscount - orderDiscountAmount);
  const taxInputPercentage = taxInput.trim() === '' ? 0 : Number(taxInput);
  const taxPercentage = isAdmin && Number.isFinite(taxInputPercentage) ? taxInputPercentage : Number(shop?.taxPercentage || 0);
  const taxAmount = roundMoney(discountedSubtotal * taxPercentage / 100);
  const total = roundMoney(discountedSubtotal + taxAmount);
  const customerPaidAmount = cashPaidAmount.trim() === '' ? 0 : Number(cashPaidAmount);
  const cashChangeAmount = paymentMethod === 'cash' && Number.isFinite(customerPaidAmount) ? roundMoney(Math.max(0, customerPaidAmount - total)) : 0;
  const hasValidMobilePaymentReference = (paymentMobileNumber.trim().length > 0 && digitsOnly(paymentMobileNumber) === paymentMobileNumber) || paymentTransactionId.trim().length > 0;
  const hasValidCardPaymentReference = cardTid.trim().length > 0 || /^\d{4}$/.test(cardLast4);
  const isPaymentReady =
    paymentMethod === 'cash'
      ? Number.isFinite(customerPaidAmount) && customerPaidAmount >= total
      : paymentMethod === 'bkash' || paymentMethod === 'nogod'
        ? hasValidMobilePaymentReference
        : paymentMethod === 'card'
          ? hasValidCardPaymentReference
          : false;

  const checkoutPayload = () => ({
    items: cartWithDiscounts,
    customerName,
    customerPhone,
    paymentMethod,
    orderDiscountType,
    orderDiscountValue,
    paymentDetails: {
      paidAmount: paymentMethod === 'cash' ? customerPaidAmount : total,
      mobileNumber: paymentMobileNumber.trim(),
      transactionId: paymentTransactionId.trim(),
      tid: cardTid.trim(),
      cardLast4,
    },
  });

/**
   * Processes the checkout — sends cart data to the backend.
   * On success: shows print modal, refreshes medicine stock.
   * On failure: shows error toast.
   */
  const handleCheckout = async () => {
    if (cart.length === 0) return;
    setLoading(true);
    try {
      if (isAdmin) {
        const taxSaved = await saveTaxPercentage();
        if (!taxSaved) return;
      }
      setShowPrintModal(true);
    } catch (error: any) {
      showToast({ type: 'error', title: 'Checkout failed', message: error.message || 'Please review the cart and try again.' });
    } finally {
      setLoading(false);
    }
  };

  const finalizePayment = async (shouldPrint: boolean) => {
    if (!isPaymentReady || loading) return;
    setLoading(true);
    try {
      if (shouldPrint) {
        const printed = await handlePrint();
        if (!printed) return;
      }
      await api.post('/sales/checkout', checkoutPayload());
      setSuccess(true);
      const updated = await api.get<Medicine[]>('/medicines');
      setMedicines(updated);
      resetOrder();
    } catch (error: any) {
      showToast({ type: 'error', title: 'Payment could not be completed', message: error.message || 'Please review the payment details and try again.' });
    } finally {
      setLoading(false);
    }
  };

/** Resets the entire order state for a new transaction */
  const resetOrder = () => { setSuccess(false); setShowPrintModal(false); setCart([]); setCustomerName(''); setCustomerPhone(''); setPaymentMethod(''); setOrderDiscountType('fixed'); setOrderDiscountValue(0); setCashPaidAmount(''); setPaymentMobileNumber(''); setPaymentTransactionId(''); setCardTid(''); setCardLast4(''); };

  // --------------------------------------------------------------
  // Medicine Filtering
  // --------------------------------------------------------------
  // Excludes expired and out-of-stock medicines; filters by name or barcode
  const filteredMedicines = medicines.filter(m => {
    const isExpired = m.status === 'expired' || isBefore(new Date(m.expiryDate), new Date());
    if (isExpired || m.status === 'out_of_stock') return false;
    return (m.name.toLowerCase().includes(searchTerm.toLowerCase()) || m.barcode?.includes(searchTerm)) && m.quantity > 0;
  });

  if (dataLoading) {
    return <LoadingScreen compact title="Loading checkout" message="Preparing inventory and customer records..." />;
  }

  return (
    <div className="h-[calc(100vh-10rem)] md:h-[calc(100vh-8rem)] flex flex-col lg:grid lg:grid-cols-[minmax(0,1.85fr)_minmax(28rem,1fr)] xl:grid-cols-[minmax(0,1.9fr)_minmax(32rem,1fr)] 2xl:grid-cols-[minmax(0,2fr)_minmax(34rem,1fr)] gap-6 relative">
      <div className={cn("min-w-0 flex flex-col bg-white rounded-[2.5rem] border border-gray-100 shadow-sm shadow-gray-200/50 overflow-hidden transition-all duration-500", isCartOpen ? "hidden lg:flex" : "flex")}>
        <div className="p-6 border-b border-gray-50 bg-gray-50/30">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="relative flex-1 group"><Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-blue-600 transition-colors" size={20} /><input type="text" placeholder="Search medicine or scan barcode..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="w-full pl-12 pr-4 py-3.5 bg-white border border-gray-100 rounded-[1.25rem] focus:ring-2 focus:ring-blue-600 outline-none transition-all text-gray-900 placeholder-gray-400 font-medium shadow-sm" autoFocus /></div>
            <button onClick={() => setIsScannerOpen(true)} className="px-6 py-3.5 bg-white border border-gray-100 text-gray-600 rounded-[1.25rem] hover:bg-gray-50 transition-all flex items-center justify-center gap-3 font-bold shadow-sm active:scale-95"><Scan size={20} className="text-blue-600" /><span>Scan Barcode</span></button>
            <div className="flex items-center bg-white border border-gray-100 rounded-[1.25rem] shadow-sm overflow-hidden">
              <button onClick={() => { setViewMode('grid'); try { localStorage.setItem('pos-view-mode', 'grid'); } catch {} }} className={cn('p-3.5 transition-all', viewMode === 'grid' ? 'bg-blue-600 text-white' : 'text-gray-400 hover:text-blue-600 hover:bg-blue-50')} title="Grid View"><LayoutGrid size={20} /></button>
              <button onClick={() => { setViewMode('row'); try { localStorage.setItem('pos-view-mode', 'row'); } catch {} }} className={cn('p-3.5 transition-all', viewMode === 'row' ? 'bg-blue-600 text-white' : 'text-gray-400 hover:text-blue-600 hover:bg-blue-50')} title="Row View"><List size={20} /></button>
            </div>
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-6 scrollbar-hide">
          {viewMode === 'grid' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
              <AnimatePresence mode="popLayout">
                {filteredMedicines.map((med) => (
                  <motion.button layout initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} key={med.id} onClick={() => addToCart(med)} className="flex flex-col text-left p-4 rounded-[2rem] bg-white border border-gray-100 hover:border-blue-600 hover:shadow-xl hover:shadow-blue-100 transition-all group relative overflow-hidden active:scale-[0.98]">
                    <div className="w-full aspect-square bg-blue-50/50 rounded-2xl mb-4 flex items-center justify-center text-blue-600 group-hover:bg-blue-600 group-hover:text-white transition-all duration-300"><Package size={32} strokeWidth={1.5} /></div>
                    <div className="space-y-1"><h4 className="text-sm font-black text-gray-900 truncate tracking-tight">{med.name}</h4><p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest truncate">{med.genericName || 'Generic'}</p></div>
                    <div className="mt-4 flex items-center justify-between"><span className="text-sm font-black text-blue-600">{formatCurrency(med.sellingPrice)}</span><span className={cn("text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-tighter", med.quantity < 10 ? "bg-orange-50 text-orange-600 border border-orange-100" : "bg-gray-50 text-gray-400 border border-gray-100")}>{med.quantity} left</span></div>
                    <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity"><div className="w-8 h-8 bg-blue-600 text-white rounded-xl flex items-center justify-center shadow-lg shadow-blue-200"><Plus size={18} /></div></div>
                  </motion.button>
                ))}
              </AnimatePresence>
              {filteredMedicines.length === 0 && (<div className="col-span-full py-20 text-center"><div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center text-gray-200 mx-auto mb-4"><Package size={40} /></div><p className="text-sm text-gray-400 font-bold uppercase tracking-widest">No medicines available</p></div>)}
            </div>
          ) : (
            <div className="space-y-2">
              <AnimatePresence mode="popLayout">
                {filteredMedicines.map((med) => (
                  <motion.button layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} key={med.id} onClick={() => addToCart(med)} className="w-full flex items-center gap-4 p-4 rounded-2xl bg-white border border-gray-100 hover:border-blue-600 hover:shadow-lg hover:shadow-blue-100 transition-all group active:scale-[0.99] text-left">
                    <div className="w-12 h-12 bg-blue-50/50 rounded-xl flex items-center justify-center text-blue-600 group-hover:bg-blue-600 group-hover:text-white transition-all duration-300 shrink-0"><Package size={22} strokeWidth={1.5} /></div>
                    <div className="flex-1 min-w-0">
                      <h4 className="text-sm font-black text-gray-900 truncate tracking-tight">{med.name}</h4>
                      <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest truncate">{med.genericName || 'Generic'}</p>
                    </div>
                    <div className="hidden sm:flex items-center gap-6 shrink-0">
                      <div className="text-right"><p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">Price</p><p className="text-sm font-black text-blue-600">{formatCurrency(med.sellingPrice)}</p></div>
                      <div className="text-right"><p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">Stock</p><p className={cn("text-sm font-black", med.quantity < 10 ? 'text-orange-600' : 'text-gray-900')}>{med.quantity}</p></div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="sm:hidden text-sm font-black text-blue-600">{formatCurrency(med.sellingPrice)}</span>
                      <span className={cn("text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-tighter sm:hidden", med.quantity < 10 ? "bg-orange-50 text-orange-600 border border-orange-100" : "bg-gray-50 text-gray-400 border border-gray-100")}>{med.quantity}</span>
                      <div className="w-9 h-9 bg-blue-600 text-white rounded-xl flex items-center justify-center shadow-lg shadow-blue-200 opacity-0 group-hover:opacity-100 transition-opacity shrink-0"><Plus size={18} /></div>
                    </div>
                  </motion.button>
                ))}
              </AnimatePresence>
              {filteredMedicines.length === 0 && (<div className="py-20 text-center"><div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center text-gray-200 mx-auto mb-4"><Package size={40} /></div><p className="text-sm text-gray-400 font-bold uppercase tracking-widest">No medicines available</p></div>)}
            </div>
          )}
        </div>
      </div>

      <div className={cn("w-full min-w-0 flex flex-col bg-white rounded-[2.5rem] border border-gray-100 shadow-sm shadow-gray-200/50 overflow-hidden transition-all duration-500", isCartOpen ? "flex fixed inset-0 z-[60] m-4 lg:relative lg:inset-auto lg:m-0" : "hidden lg:flex")}>
        <div className="p-6 border-b border-gray-50 flex items-center justify-between bg-gray-50/30">
          <div className="flex items-center gap-3"><div className="w-10 h-10 bg-blue-600 text-white rounded-2xl flex items-center justify-center shadow-lg shadow-blue-200"><ShoppingCart size={20} /></div><div><h3 className="text-lg font-black text-gray-900 tracking-tight">Order Summary</h3><p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">{cart.length} items in cart</p></div></div>
          <div className="flex items-center gap-2">{cart.length > 0 && (<button onClick={() => { setCart([]); setOrderDiscountType('fixed'); setOrderDiscountValue(0); }} className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all" title="Clear Cart"><Trash2 size={20} /></button>)}<button onClick={() => setIsCartOpen(false)} className="p-2 text-gray-400 hover:bg-gray-100 rounded-xl lg:hidden"><X size={20} /></button></div>
        </div>
        <div className="flex-1 overflow-y-auto p-6 space-y-4 scrollbar-hide">
          <AnimatePresence mode="popLayout">
            {cartWithDiscounts.map((item) => (
              <motion.div layout initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} key={item.medicineId} className="p-3 rounded-2xl bg-gray-50/50 border border-transparent hover:border-gray-100 hover:bg-white transition-all group space-y-3">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-white rounded-xl flex items-center justify-center text-blue-600 border border-gray-100 group-hover:shadow-md"><Package size={20} /></div>
                  <div className="flex-1 min-w-0"><h5 className="text-sm font-bold text-gray-900 truncate">{item.name}</h5><p className="text-xs text-gray-400 font-medium">{formatCurrency(item.price)} / unit</p></div>
                  <div className="flex items-center gap-2 bg-white rounded-xl p-1 border border-gray-100 shadow-sm"><button onClick={() => updateCartQuantity(item.medicineId, -1)} className="w-8 h-8 flex items-center justify-center text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all active:scale-90"><Minus size={14} /></button><input type="number" min="1" value={item.quantity || ''} onChange={(e) => setCartQuantity(item.medicineId, e.target.value)} onBlur={() => commitCartQuantity(item.medicineId)} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} className="text-sm font-black w-10 text-center text-gray-900 bg-transparent outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" /><button onClick={() => updateCartQuantity(item.medicineId, 1)} className="w-8 h-8 flex items-center justify-center text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all active:scale-90"><Plus size={14} /></button></div>
                  <button onClick={() => removeFromCart(item.medicineId)} className="p-2 text-gray-300 hover:text-red-600 transition-colors"><X size={18} /></button>
                </div>
                <div className="grid grid-cols-[auto_1fr_auto] items-center gap-2">
                  <div className="flex items-center bg-white border border-gray-100 rounded-xl p-1">
                    <button onClick={() => updateItemDiscountType(item.medicineId, 'fixed')} className={cn("w-8 h-8 flex items-center justify-center rounded-lg transition-all", item.discountType === 'fixed' ? "bg-blue-600 text-white" : "text-gray-400 hover:text-blue-600")} title="Fixed discount"><BadgeDollarSign size={14} /></button>
                    <button onClick={() => updateItemDiscountType(item.medicineId, 'percent')} className={cn("w-8 h-8 flex items-center justify-center rounded-lg transition-all", item.discountType === 'percent' ? "bg-blue-600 text-white" : "text-gray-400 hover:text-blue-600")} title="Percentage discount"><Percent size={14} /></button>
                  </div>
                  <input type="number" min="0" max={item.discountType === 'percent' ? 100 : item.price * item.quantity} step="0.01" value={item.discountValue || ''} onChange={(e) => updateItemDiscountValue(item.medicineId, e.target.value)} placeholder="Discount" className="min-w-0 px-3 py-2 bg-white border border-gray-100 rounded-xl text-xs font-bold text-gray-900 outline-none focus:ring-2 focus:ring-blue-600 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" />
                  <div className="text-right"><p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Net</p><p className="text-xs font-black text-gray-900">{formatCurrency(item.lineTotal || 0)}</p></div>
                </div>
              </motion.div>
            ))}
          </AnimatePresence>
          {cart.length === 0 && (<div className="h-full flex flex-col items-center justify-center text-gray-300 py-12"><div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mb-4"><ShoppingCart size={40} strokeWidth={1} className="opacity-20" /></div><p className="text-sm font-bold uppercase tracking-widest">Cart is empty</p><p className="text-xs mt-1">Select medicines to start order</p></div>)}
        </div>
        <div className="p-6 border-t border-gray-50 bg-gray-50/30 space-y-6">
          <div className="space-y-3">
            <div className="relative group"><User className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-blue-600 transition-colors" size={18} /><input type="text" placeholder={user?.role === 'employee' ? 'Matched Customer Name' : 'Customer Name (Optional)'} value={customerName} onChange={(e) => handleCustomerNameChange(e.target.value)} readOnly={!canEditCustomerName} disabled={user?.role === 'employee'} pattern="[\p{L}\s'.-]*" className={cn("w-full pl-12 pr-4 py-3 bg-white border border-gray-100 rounded-2xl focus:ring-2 focus:ring-blue-600 outline-none text-sm font-medium shadow-sm", !canEditCustomerName && "bg-gray-50 text-gray-500 cursor-not-allowed")} /></div>
            <div className="relative group"><Phone className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-blue-600 transition-colors" size={18} /><input type="tel" inputMode="numeric" pattern="[0-9]*" placeholder="Phone Number" value={customerPhone} onChange={(e) => handlePhoneChange(e.target.value)} className="w-full pl-12 pr-4 py-3 bg-white border border-gray-100 rounded-2xl focus:ring-2 focus:ring-blue-600 outline-none text-sm font-medium shadow-sm" /></div>
          </div>
          <div className="space-y-2 px-2">
            <div className="flex items-center justify-between text-xs font-bold text-gray-400 uppercase tracking-widest"><span>Subtotal</span><span className="text-gray-900">{formatCurrency(subtotal)}</span></div>
            {productDiscountAmount > 0 && <div className="flex items-center justify-between text-xs font-bold text-gray-400 uppercase tracking-widest"><span>Product Discount</span><span className="text-rose-600">-{formatCurrency(productDiscountAmount)}</span></div>}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-gray-400 uppercase tracking-widest"><span>Order Discount</span><span className="text-rose-600">-{formatCurrency(orderDiscountAmount)}</span></div>
              <div className="grid grid-cols-[auto_1fr] gap-2">
                <div className="flex items-center bg-white border border-gray-100 rounded-xl p-1">
                  <button onClick={() => { setOrderDiscountType('fixed'); setOrderDiscountValue(Math.min(orderDiscountValue, afterProductDiscount)); }} className={cn("w-8 h-8 flex items-center justify-center rounded-lg transition-all", orderDiscountType === 'fixed' ? "bg-blue-600 text-white" : "text-gray-400 hover:text-blue-600")} title="Fixed order discount"><BadgeDollarSign size={14} /></button>
                  <button onClick={() => { setOrderDiscountType('percent'); setOrderDiscountValue(Math.min(orderDiscountValue, 100)); }} className={cn("w-8 h-8 flex items-center justify-center rounded-lg transition-all", orderDiscountType === 'percent' ? "bg-blue-600 text-white" : "text-gray-400 hover:text-blue-600")} title="Percentage order discount"><Percent size={14} /></button>
                </div>
                <input type="number" min="0" max={orderDiscountType === 'percent' ? 100 : afterProductDiscount} step="0.01" value={orderDiscountValue || ''} onChange={(e) => setOrderDiscountValue(numericDiscountValue(e.target.value, orderDiscountType, afterProductDiscount))} placeholder="Order discount" className="min-w-0 px-3 py-2 bg-white border border-gray-100 rounded-xl text-xs font-bold text-gray-900 outline-none focus:ring-2 focus:ring-blue-600 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" />
              </div>
            </div>
            {totalDiscountAmount > 0 && <div className="flex items-center justify-between text-xs font-bold text-gray-400 uppercase tracking-widest"><span>Total Discount</span><span className="text-rose-600">-{formatCurrency(totalDiscountAmount)}</span></div>}
            <div className="flex items-center justify-between text-xs font-bold text-gray-400 uppercase tracking-widest"><span>Discounted Subtotal</span><span className="text-gray-900">{formatCurrency(discountedSubtotal)}</span></div>
            <div className="flex items-center justify-between gap-3 text-xs font-bold text-gray-400 uppercase tracking-widest">
              <div className="flex items-center gap-2">
                <span>Tax</span>
                <div className="relative">
                  <input type="number" min="0" max="100" step="0.01" value={taxInput} onChange={(e) => handleTaxInputChange(e.target.value)} onBlur={saveTaxPercentage} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} disabled={!isAdmin} className={cn("w-16 rounded-xl border border-gray-100 bg-white px-2 py-1 pr-5 text-right text-xs font-black text-gray-900 outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-gray-50 disabled:text-gray-400 disabled:cursor-not-allowed [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none")} />
                  <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-black text-gray-400">%</span>
                </div>
              </div>
              <span className="text-gray-900">{formatCurrency(taxAmount)}</span>
            </div>
            <div className="flex items-center justify-between pt-4 border-t border-gray-100"><span className="text-sm font-black text-gray-900 uppercase tracking-tighter">Total Amount</span><span className="text-2xl font-black text-blue-600">{formatCurrency(total)}</span></div>
          </div>
          <div className="space-y-3 px-2"><p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">Select Payment Method</p><div className="grid grid-cols-2 gap-2">{[{ id: 'cash', label: 'Cash' }, { id: 'bkash', label: 'bKash' }, { id: 'nogod', label: 'Nagad' }, { id: 'card', label: 'Card' }].map((method) => (<button key={method.id} onClick={() => setPaymentMethod(method.id as any)} className={cn("py-3 px-4 rounded-xl border text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2", paymentMethod === method.id ? "bg-blue-600 border-blue-600 text-white shadow-lg shadow-blue-100" : "bg-white border-gray-100 text-gray-500 hover:border-blue-200")}><div className={cn("w-2 h-2 rounded-full", paymentMethod === method.id ? "bg-white" : "bg-gray-200")} />{method.label}</button>))}</div></div>
          <div className="space-y-3">
            <button onClick={handleCheckout} disabled={cart.length === 0 || loading || success || !paymentMethod} className={cn("w-full py-4 rounded-[1.5rem] font-black text-sm uppercase tracking-widest transition-all flex items-center justify-center gap-3 shadow-xl active:scale-[0.98]", success ? "bg-green-600 text-white shadow-green-100" : "bg-blue-600 text-white shadow-blue-100 hover:bg-blue-700 disabled:opacity-50 disabled:shadow-none")}>{loading ? (<Loader2 className="animate-spin" size={20} />) : success ? (<><CheckCircle size={20} /> Order Completed</>) : (<><CreditCard size={20} /> Complete Checkout</>)}</button>
            <AnimatePresence>{success && (<motion.button initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }} onClick={() => handlePrint()} className="w-full py-3.5 bg-white border border-gray-100 text-blue-600 rounded-[1.5rem] text-xs font-black uppercase tracking-widest hover:bg-gray-50 transition-all flex items-center justify-center gap-3 shadow-sm active:scale-[0.98]"><Printer size={18} /> Print Receipt</motion.button>)}</AnimatePresence>
          </div>
        </div>
      </div>

      <button onClick={() => setIsCartOpen(true)} className={cn("fixed bottom-24 right-6 z-50 w-16 h-16 bg-blue-600 text-white rounded-full shadow-2xl shadow-blue-300 flex items-center justify-center lg:hidden transition-all active:scale-90", isCartOpen ? "scale-0 opacity-0" : "scale-100 opacity-100")}><ShoppingCart size={24} />{cart.length > 0 && (<span className="absolute -top-1 -right-1 w-6 h-6 bg-rose-500 text-white text-[10px] font-black rounded-full flex items-center justify-center border-2 border-white">{cart.length}</span>)}</button>

      {isScannerOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-md overflow-hidden border border-white">
            <div className="px-8 py-6 border-b border-gray-50 flex items-center justify-between bg-gray-50/30"><div><h3 className="text-xl font-black text-gray-900 tracking-tight">Scanner</h3><p className="text-xs text-gray-500 font-medium">Scan medicine barcode to add to cart</p></div><button onClick={() => setIsScannerOpen(false)} className="w-10 h-10 flex items-center justify-center bg-white border border-gray-100 rounded-2xl text-gray-400 hover:text-gray-600 hover:shadow-md transition-all"><X size={20} /></button></div>
            <div className="p-8"><div id="reader" className="w-full overflow-hidden rounded-[2rem] border-4 border-gray-50 shadow-inner bg-gray-50"></div><div className="mt-6 flex items-center gap-3 p-4 bg-blue-50 rounded-2xl border border-blue-100"><div className="w-8 h-8 bg-blue-600 text-white rounded-xl flex items-center justify-center flex-shrink-0"><Scan size={16} /></div><p className="text-xs text-blue-700 font-medium leading-relaxed">Position the barcode or QR code within the frame to scan automatically.</p></div></div>
          </motion.div>
        </div>
      )}

      <div className="absolute -left-[9999px] top-0">
        <div ref={receiptRef} className="p-8 text-black font-mono text-sm w-[300px] bg-white" style={{ color: '#000000', backgroundColor: '#ffffff' }}>
          <div className="text-center mb-6"><div className="flex justify-center mb-2"><div className="w-12 h-12 bg-black text-white rounded-xl flex items-center justify-center" style={{ backgroundColor: '#000000', color: '#ffffff' }}><Receipt size={24} /></div></div><h2 className="text-xl font-black uppercase tracking-tight" style={{ color: '#000000' }}>{shop?.name}</h2><p className="text-[10px] mt-1" style={{ color: '#4b5563' }}>{shop?.address || 'Pharmacy Management System'}</p><p className="text-[10px]" style={{ color: '#4b5563' }}>Tel: {customerPhone || 'N/A'}</p></div>
          <div className="py-3 mb-4 space-y-1" style={{ borderTop: '1px solid #e5e7eb', borderBottom: '1px solid #e5e7eb' }}><div className="flex justify-between text-[10px]"><span className="font-bold uppercase">Date:</span><span>{new Date().toLocaleString()}</span></div><div className="flex justify-between text-[10px]"><span className="font-bold uppercase">Cashier:</span><span>{user?.name}</span></div><div className="flex justify-between text-[10px]"><span className="font-bold uppercase">Customer:</span><span>{customerName || 'Guest'}</span></div><div className="flex justify-between text-[10px]"><span className="font-bold uppercase">Payment:</span><span className="uppercase">{paymentMethod}</span></div>{paymentMethod === 'cash' && <><div className="flex justify-between text-[10px]"><span className="font-bold uppercase">Paid:</span><span>{formatCurrency(customerPaidAmount)}</span></div><div className="flex justify-between text-[10px]"><span className="font-bold uppercase">Change:</span><span>{formatCurrency(cashChangeAmount)}</span></div></>}{(paymentMethod === 'bkash' || paymentMethod === 'nogod') && <><div className="flex justify-between text-[10px]"><span className="font-bold uppercase">Mobile:</span><span>{paymentMobileNumber}</span></div><div className="flex justify-between text-[10px]"><span className="font-bold uppercase">Txn ID:</span><span>{paymentTransactionId}</span></div></>}{paymentMethod === 'card' && <><div className="flex justify-between text-[10px]"><span className="font-bold uppercase">TID:</span><span>{cardTid}</span></div><div className="flex justify-between text-[10px]"><span className="font-bold uppercase">Card:</span><span>**** {cardLast4}</span></div></>}</div>
          <table className="w-full mb-6"><thead><tr className="text-left text-[10px] font-bold uppercase" style={{ borderBottom: '1px solid #e5e7eb' }}><th className="pb-2">Item</th><th className="pb-2 text-right">Qty</th><th className="pb-2 text-right">Net</th></tr></thead><tbody className="text-[10px]">{cartWithDiscounts.map(item => (<tr key={item.medicineId}><td className="py-2 font-medium">{item.name}{(item.discountAmount || 0) > 0 && <span className="block text-[8px]" style={{ color: '#6b7280' }}>Disc: {item.discountType === 'percent' ? `${item.discountValue}%` : formatCurrency(item.discountValue || 0)}</span>}</td><td className="py-2 text-right">{item.quantity}</td><td className="py-2 text-right">{formatCurrency(item.lineTotal || 0)}</td></tr>))}</tbody></table>
          <div className="pt-4 space-y-2" style={{ borderTop: '2px dashed #e5e7eb' }}><div className="flex justify-between text-xs"><span className="font-bold uppercase">Subtotal</span><span>{formatCurrency(subtotal)}</span></div>{productDiscountAmount > 0 && <div className="flex justify-between text-xs"><span className="font-bold uppercase">Product Discount</span><span>-{formatCurrency(productDiscountAmount)}</span></div>}{orderDiscountAmount > 0 && <div className="flex justify-between text-xs"><span className="font-bold uppercase">Order Discount</span><span>-{formatCurrency(orderDiscountAmount)}</span></div>}{totalDiscountAmount > 0 && <div className="flex justify-between text-xs"><span className="font-bold uppercase">Discounted Subtotal</span><span>{formatCurrency(discountedSubtotal)}</span></div>}{taxPercentage > 0 && (<div className="flex justify-between text-xs"><span className="font-bold uppercase">Tax ({taxPercentage}%)</span><span>{formatCurrency(taxAmount)}</span></div>)}<div className="flex justify-between text-lg font-black uppercase tracking-tighter" style={{ color: '#2563eb' }}><span>Total</span><span>{formatCurrency(total)}</span></div></div>
          <div className="text-center mt-10 space-y-1"><p className="text-[10px] font-bold uppercase tracking-widest">Thank you for your visit!</p><p className="text-[8px]" style={{ color: '#6b7280' }}>Medicines once sold cannot be returned.</p><div className="mt-4 pt-4" style={{ borderTop: '1px solid #f3f4f6' }}><p className="text-[8px] italic" style={{ color: '#9ca3af' }}>Powered by MediVault</p></div></div>
        </div>
      </div>

      <AnimatePresence>
        {showPrintModal && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-lg overflow-hidden border border-white p-8">
              <div className="flex items-start justify-between gap-4 mb-6">
                <div>
                  <h3 className="text-2xl font-black text-gray-900 mb-1">Payment</h3>
                  <p className="text-xs text-gray-400 font-bold uppercase tracking-widest">{paymentMethod.toUpperCase()} payment details</p>
                </div>
                <button onClick={() => setShowPrintModal(false)} disabled={loading} className="p-2 text-gray-400 hover:bg-gray-100 rounded-xl transition-all disabled:opacity-40" title="Back"><ArrowLeft size={20} /></button>
              </div>

              <div className="rounded-[2rem] bg-blue-50 border border-blue-100 p-5 mb-6">
                <p className="text-[10px] font-black text-blue-500 uppercase tracking-widest mb-1">Total Payable</p>
                <p className="text-4xl font-black text-blue-700 tracking-tight">{formatCurrency(total)}</p>
              </div>

              <div className="space-y-4 mb-6">
                {paymentMethod === 'cash' && (
                  <>
                    <div>
                      <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Customer Paid Amount</label>
                      <input type="number" min={total} step="0.01" value={cashPaidAmount} onChange={(e) => setCashPaidAmount(e.target.value.replace(/[^\d.]/g, ''))} className="mt-2 w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-2xl text-sm font-bold text-gray-900 outline-none focus:ring-2 focus:ring-blue-600 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" autoFocus />
                    </div>
                    <div className="flex items-center justify-between text-sm font-black rounded-2xl bg-gray-50 border border-gray-100 p-4"><span className="text-gray-500 uppercase tracking-widest text-[10px]">Return Change</span><span className={cn(customerPaidAmount && customerPaidAmount < total ? 'text-rose-600' : 'text-gray-900')}>{formatCurrency(cashChangeAmount)}</span></div>
                    {cashPaidAmount !== '' && customerPaidAmount < total && <p className="text-xs font-bold text-rose-600">Customer paid amount must be at least the payable amount.</p>}
                  </>
                )}

                {(paymentMethod === 'bkash' || paymentMethod === 'nogod') && (
                  <>
                    <div>
                      <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Mobile Number</label>
                      <input type="tel" inputMode="numeric" value={paymentMobileNumber} onChange={(e) => setPaymentMobileNumber(digitsOnly(e.target.value))} className="mt-2 w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-2xl text-sm font-bold text-gray-900 outline-none focus:ring-2 focus:ring-blue-600" autoFocus />
                    </div>
                    <div>
                      <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Transaction ID</label>
                      <input type="text" value={paymentTransactionId} onChange={(e) => setPaymentTransactionId(e.target.value.trim())} className="mt-2 w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-2xl text-sm font-bold text-gray-900 outline-none focus:ring-2 focus:ring-blue-600" />
                    </div>
                    <p className="text-xs font-bold text-gray-400">Enter either mobile number or Transaction ID to continue.</p>
                  </>
                )}

                {paymentMethod === 'card' && (
                  <>
                    <div>
                      <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">TID</label>
                      <input type="text" value={cardTid} onChange={(e) => setCardTid(e.target.value.trim())} className="mt-2 w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-2xl text-sm font-bold text-gray-900 outline-none focus:ring-2 focus:ring-blue-600" autoFocus />
                    </div>
                    <div>
                      <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Card Last 4 Digits</label>
                      <input type="tel" inputMode="numeric" maxLength={4} value={cardLast4} onChange={(e) => setCardLast4(digitsOnly(e.target.value).slice(0, 4))} className="mt-2 w-full px-4 py-3 bg-gray-50 border border-gray-100 rounded-2xl text-sm font-bold text-gray-900 outline-none focus:ring-2 focus:ring-blue-600" />
                    </div>
                    {cardLast4.length > 0 && cardLast4.length !== 4 && <p className="text-xs font-bold text-rose-600">Last four digits must be exactly 4 numbers.</p>}
                    <p className="text-xs font-bold text-gray-400">Enter either TID or exactly 4 card digits to continue.</p>
                  </>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button onClick={() => finalizePayment(true)} disabled={!isPaymentReady || loading} className="w-full py-4 bg-blue-600 text-white rounded-2xl font-bold shadow-lg shadow-blue-200 flex items-center justify-center gap-2 hover:bg-blue-700 transition-all disabled:opacity-50 disabled:shadow-none"><Printer size={20} /> {loading ? 'Saving...' : 'Print Receipt'}</button>
                <button onClick={() => finalizePayment(false)} disabled={!isPaymentReady || loading} className="w-full py-4 bg-gray-100 text-gray-600 rounded-2xl font-bold hover:bg-gray-200 transition-all disabled:opacity-50">{loading ? 'Saving...' : 'Skip Printing'}</button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default POS;
