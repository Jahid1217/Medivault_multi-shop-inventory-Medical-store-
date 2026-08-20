import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import jsPDF from 'jspdf';
import { Download, FileSpreadsheet, FileText, Search, BarChart3, Package, ShoppingCart, Users, UserCircle, Loader2 } from 'lucide-react';
import { API_BASE, api, getToken } from '../lib/apiClient';
import { cn, formatCurrency } from '../lib/utils';
import LoadingScreen from '../components/LoadingScreen';
import { useToast } from '../components/ToastContext';

type ReportType = 'inventory' | 'sales' | 'employees' | 'customers' | 'complete';
type FilterType = 'daily' | 'monthly' | 'yearly' | 'custom';

type ReportData = any;

const tabs: { id: ReportType; label: string; icon: any }[] = [
  { id: 'inventory', label: 'Inventory Report', icon: Package },
  { id: 'sales', label: 'Sales Report', icon: ShoppingCart },
  { id: 'employees', label: 'Employee Report', icon: UserCircle },
  { id: 'customers', label: 'Customer Report', icon: Users },
  { id: 'complete', label: 'Complete Business Report', icon: BarChart3 },
];

const today = new Date().toISOString().slice(0, 10);
const month = today.slice(0, 7);
const year = today.slice(0, 4);

function escapeXml(value: unknown) {
  return String(value ?? '').replace(/[<>&'"]/g, (char) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[char] || char));
}

function downloadBlob(filename: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function flattenValue(value: any) {
  if (Array.isArray(value)) return value.map((item) => item.name ? `${item.name} x${item.quantity}` : JSON.stringify(item)).join('; ');
  if (value && typeof value === 'object') return JSON.stringify(value);
  return value ?? '';
}

function worksheet(name: string, rows: any[]) {
  const columns = Array.from(rows.reduce((set: Set<string>, row: any) => {
    Object.keys(row || {}).forEach((key) => set.add(key));
    return set;
  }, new Set<string>()));
  const dataRows = [
    columns,
    ...rows.map((row) => columns.map((column) => flattenValue(row[column]))),
  ];
  return `<Worksheet ss:Name="${escapeXml(name.slice(0, 31))}"><Table>${dataRows.map((row) => `<Row>${row.map((cell) => `<Cell><Data ss:Type="${typeof cell === 'number' ? 'Number' : 'String'}">${escapeXml(cell)}</Data></Cell>`).join('')}</Row>`).join('')}</Table></Worksheet>`;
}

function exportExcel(filename: string, sheets: { name: string; rows: any[] }[]) {
  const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
${sheets.map((sheet) => worksheet(sheet.name, sheet.rows.length ? sheet.rows : [{ Empty: 'No data' }])).join('')}
</Workbook>`;
  downloadBlob(filename, xml, 'application/vnd.ms-excel;charset=utf-8');
}

function summaryRows(summary: Record<string, any>) {
  return Object.entries(summary || {}).map(([Metric, Value]) => ({ Metric, Value }));
}

async function downloadReport(endpoint: string, filename: string) {
  const token = getToken();
  const response = await fetch(`${API_BASE}${endpoint}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(`Export failed with status ${response.status}`);
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function addPdfTable(pdf: jsPDF, title: string, rows: any[], startY: number) {
  let y = startY;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.text(title, 12, y);
  y += 7;
  const sample = rows[0] || {};
  const columns = Object.keys(sample).slice(0, 6);
  pdf.setFontSize(7);
  pdf.setFont('helvetica', 'bold');
  pdf.text(columns.join(' | '), 12, y);
  y += 5;
  pdf.setFont('helvetica', 'normal');
  for (const row of rows.slice(0, 28)) {
    if (y > 280) {
      pdf.addPage();
      y = 16;
    }
    pdf.text(columns.map((column) => String(flattenValue(row[column])).slice(0, 24)).join(' | '), 12, y);
    y += 5;
  }
  return y + 4;
}

function exportPdf(filename: string, title: string, data: ReportData, sheets: { name: string; rows: any[] }[]) {
  const pdf = new jsPDF('p', 'mm', 'a4');
  const pageWidth = pdf.internal.pageSize.getWidth();
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(16);
  pdf.text(data?.shop?.name || 'MediVault', 12, 16);
  pdf.setFontSize(12);
  pdf.text(title, 12, 24);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.text(`Date range: ${new Date(data.range.from).toLocaleDateString()} - ${new Date(data.range.to).toLocaleDateString()}`, 12, 31);
  pdf.text(`Generated: ${new Date().toLocaleString()}`, 12, 36);
  let y = 46;
  for (const sheet of sheets) y = addPdfTable(pdf, sheet.name, sheet.rows, y);
  const totalPages = pdf.getNumberOfPages();
  for (let i = 1; i <= totalPages; i += 1) {
    pdf.setPage(i);
    pdf.setFontSize(8);
    pdf.text(`Page ${i} of ${totalPages}`, pageWidth - 12, 290, { align: 'right' });
    pdf.text('MediVault Reports', 12, 290);
  }
  pdf.save(filename);
}

const Reports: React.FC = () => {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<ReportType>('sales');
  const [filterType, setFilterType] = useState<FilterType>('daily');
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [sortKey, setSortKey] = useState('');
  const [page, setPage] = useState(1);

  const query = useMemo(() => {
    const from = filterType === 'monthly' ? `${fromDate.slice(0, 7)}-01` : filterType === 'yearly' ? `${fromDate.slice(0, 4)}-01-01` : fromDate;
    const to = filterType === 'custom' ? toDate : from;
    return `type=${filterType}&from=${from}&to=${to}`;
  }, [filterType, fromDate, toDate]);

  useEffect(() => {
    setLoading(true);
    api.get<ReportData>(`/reports?${query}`)
      .then(setData)
      .catch((error: any) => showToast({ type: 'error', title: 'Reports unavailable', message: error.message || 'Could not load reports.' }))
      .finally(() => setLoading(false));
  }, [query]);

  useEffect(() => { setPage(1); setSearch(''); setSortKey(''); }, [activeTab]);

  if (loading && !data) return <LoadingScreen compact title="Loading reports" message="Calculating business reports from current records..." />;
  if (!data) return null;

  const section = activeTab === 'complete' ? null : data[activeTab];
  const rows = activeTab === 'complete' ? [] : section.rows || [];
  const summary = activeTab === 'complete' ? {
    sales: data.sales.summary.totalSales,
    inventoryValue: data.inventory.summary.totalInventoryValue,
    employees: data.employees.summary.totalEmployees,
    customers: data.customers.summary.totalCustomers,
  } : section.summary;
  const filteredRows = rows
    .filter((row: any) => JSON.stringify(row).toLowerCase().includes(search.toLowerCase()))
    .sort((a: any, b: any) => sortKey ? String(a[sortKey] ?? '').localeCompare(String(b[sortKey] ?? '')) : 0);
  const pageRows = filteredRows.slice((page - 1) * 10, page * 10);
  const columns = activeTab === 'sales'
    ? ['orderId', 'date', 'customerName', 'customerPhone', 'quantity', 'originalAmount', 'productLevelDiscount', 'productDiscountType', 'orderLevelDiscount', 'orderDiscountTypeDisplay', 'totalDiscountAmount', 'totalAmount']
    : Object.keys(filteredRows[0] || rows[0] || {}).filter((key) => !['items'].includes(key)).slice(0, 10);
  const totalPages = Math.max(1, Math.ceil(filteredRows.length / 10));

  const sheetsFor = (type: ReportType) => type === 'complete'
    ? [
      { name: 'Summary', rows: [{ ...data.sales.summary, ...data.inventory.summary, ...data.employees.summary, ...data.customers.summary }] },
      { name: 'Sales', rows: data.sales.rows },
      { name: 'Inventory', rows: data.inventory.rows },
      { name: 'Employees', rows: data.employees.rows },
      { name: 'Customers', rows: data.customers.rows },
    ]
    : [
      { name: 'Summary', rows: summaryRows(data[type].summary) },
      { name: tabs.find((tab) => tab.id === type)?.label || type, rows: data[type].rows },
    ];

  const exportCurrentPdf = async () => {
    try {
      await downloadReport(`/reports/export/pdf?${query}&reportType=${activeTab}`, `Business_Report_${activeTab}.pdf`);
    } catch (error: any) {
      showToast({ type: 'error', title: 'PDF export failed', message: error.message || 'Please try again.' });
    }
  };
  const exportCurrentExcel = async () => {
    try {
      await downloadReport(`/reports/export/excel?${query}&reportType=${activeTab}`, `Business_Report_${activeTab}.xlsx`);
    } catch (error: any) {
      showToast({ type: 'error', title: 'Excel export failed', message: error.message || 'Please try again.' });
    }
  };

  const chartData = data.sales.charts.dailySalesTrend;
  const pieData = data.sales.charts.paymentMethodBreakdown;
  const previewTables = [
    { title: 'Sales Transactions', rows: data.sales.rows, columns: ['orderId', 'date', 'customerName', 'customerPhone', 'quantity', 'originalAmount', 'productLevelDiscount', 'productDiscountType', 'orderLevelDiscount', 'orderDiscountTypeDisplay', 'totalDiscountAmount', 'totalAmount'] },
    { title: 'Inventory Status', rows: data.inventory.rows, columns: ['productId', 'sku', 'productName', 'category', 'currentStock', 'status'] },
    { title: 'Employees', rows: data.employees.rows, columns: ['employeeId', 'employeeName', 'phone', 'email', 'status', 'totalSalesGenerated'] },
    { title: 'Customers', rows: data.customers.rows, columns: ['customerId', 'customerName', 'phone', 'createdDate', 'totalOrders', 'totalPurchaseAmount'] },
  ];
  const renderCell = (column: string, value: any) => {
    if (column.toLowerCase().includes('type')) return String(flattenValue(value)).slice(0, 80);
    if (column.toLowerCase().includes('amount') || column.toLowerCase().includes('value') || column.toLowerCase().includes('price') || column.toLowerCase().includes('sales') || column.toLowerCase().includes('paid') || column.toLowerCase().includes('due') || column.toLowerCase().includes('spent') || column.toLowerCase().includes('discount')) return formatCurrency(Number(value || 0));
    if (column.toLowerCase().includes('date') && value) return new Date(value).toLocaleString();
    return String(flattenValue(value)).slice(0, 80);
  };

  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-6">
        <div>
          <h1 className="text-4xl font-black text-slate-900 tracking-tight mb-2">Reports</h1>
          <p className="text-slate-500 font-medium">Inventory, sales, employee, and customer analytics from real business records.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={exportCurrentPdf} className="flex items-center gap-2 px-4 py-3 bg-white border border-slate-200 text-slate-700 rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-slate-50"><FileText size={16} /> Export PDF</button>
          <button onClick={exportCurrentExcel} className="flex items-center gap-2 px-4 py-3 bg-blue-600 text-white rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-blue-700"><FileSpreadsheet size={16} /> Export Excel</button>
        </div>
      </div>

      <div className="bg-white rounded-[2rem] border border-slate-100 p-4 shadow-sm">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          <select value={filterType} onChange={(e) => setFilterType(e.target.value as FilterType)} className="px-4 py-3 bg-slate-50 rounded-2xl border border-slate-100 text-sm font-bold outline-none">
            <option value="daily">Daily</option>
            <option value="monthly">Monthly</option>
            <option value="yearly">Yearly</option>
            <option value="custom">Custom Date Range</option>
          </select>
          <input type={filterType === 'monthly' ? 'month' : filterType === 'yearly' ? 'number' : 'date'} min="2000" max="2100" value={filterType === 'monthly' ? fromDate.slice(0, 7) : filterType === 'yearly' ? fromDate.slice(0, 4) : fromDate} onChange={(e) => setFromDate(filterType === 'monthly' ? `${e.target.value}-01` : filterType === 'yearly' ? `${e.target.value}-01-01` : e.target.value)} className="px-4 py-3 bg-slate-50 rounded-2xl border border-slate-100 text-sm font-bold outline-none" />
          <input type="date" value={toDate} disabled={filterType !== 'custom'} onChange={(e) => setToDate(e.target.value)} className="px-4 py-3 bg-slate-50 rounded-2xl border border-slate-100 text-sm font-bold outline-none disabled:opacity-40" />
          <div className="md:col-span-2 relative"><Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={18} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search current report..." className="w-full pl-11 pr-4 py-3 bg-slate-50 rounded-2xl border border-slate-100 text-sm font-bold outline-none" /></div>
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-2">
        {tabs.map((tab) => <button key={tab.id} onClick={() => setActiveTab(tab.id)} className={cn('flex items-center gap-2 px-5 py-3 rounded-2xl text-xs font-black uppercase tracking-widest border transition-all whitespace-nowrap', activeTab === tab.id ? 'bg-blue-600 text-white border-blue-600 shadow-lg shadow-blue-100' : 'bg-white text-slate-500 border-slate-100 hover:text-blue-600')}><tab.icon size={16} />{tab.label}</button>)}
      </div>

      {loading && <div className="flex items-center gap-2 text-sm font-bold text-slate-500"><Loader2 className="animate-spin" size={16} /> Refreshing report data...</div>}

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {Object.entries(summary).map(([key, value]) => (
          <motion.div key={key} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="bg-white p-5 rounded-[1.5rem] border border-slate-100 shadow-sm">
            <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-2">{key.replace(/([A-Z])/g, ' $1')}</p>
            <p className="text-2xl font-black text-slate-900">{typeof value === 'number' && ['total', 'sales', 'value', 'due', 'paid', 'average'].some((term) => key.toLowerCase().includes(term)) ? formatCurrency(Number(value)) : String(value ?? 'N/A')}</p>
          </motion.div>
        ))}
      </div>

      {(activeTab === 'sales' || activeTab === 'complete') && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
          <div className="xl:col-span-2 bg-white p-5 rounded-[2rem] border border-slate-100 h-80"><p className="text-sm font-black text-slate-900 mb-4">Sales Trend</p><ResponsiveContainer width="100%" height="85%"><LineChart data={chartData}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="label" /><YAxis /><Tooltip formatter={(value) => formatCurrency(Number(value))} /><Line type="monotone" dataKey="value" stroke="#2563eb" strokeWidth={3} /></LineChart></ResponsiveContainer></div>
          <div className="bg-white p-5 rounded-[2rem] border border-slate-100 h-80"><p className="text-sm font-black text-slate-900 mb-4">Payment Methods</p><ResponsiveContainer width="100%" height="85%"><PieChart><Pie data={pieData} dataKey="value" nameKey="label" outerRadius={90}>{pieData.map((_: any, index: number) => <Cell key={index} fill={['#2563eb', '#16a34a', '#f59e0b', '#e11d48'][index % 4]} />)}</Pie><Tooltip formatter={(value) => formatCurrency(Number(value))} /></PieChart></ResponsiveContainer></div>
        </div>
      )}

      {activeTab === 'complete' ? (
        <div className="space-y-5">
          <div className="bg-white rounded-[2rem] border border-slate-100 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100"><h3 className="text-lg font-black text-slate-900">Executive Summary</h3><p className="text-xs font-bold text-slate-400 uppercase tracking-widest">Structured business report summary</p></div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-slate-50"><tr><th className="px-5 py-3 text-[10px] font-black text-slate-400 uppercase tracking-widest">Metric</th><th className="px-5 py-3 text-[10px] font-black text-slate-400 uppercase tracking-widest">Value</th><th className="px-5 py-3 text-[10px] font-black text-slate-400 uppercase tracking-widest">Metric</th><th className="px-5 py-3 text-[10px] font-black text-slate-400 uppercase tracking-widest">Value</th></tr></thead>
                <tbody>
                  {[
                    ['Total Sales', formatCurrency(data.sales.summary.totalSales), 'Total Orders', data.sales.summary.totalOrders],
                    ['Items Sold', `${data.sales.summary.totalItemsSold} units`, 'Total Paid', formatCurrency(data.sales.summary.totalPaid)],
                    ['Total Due', formatCurrency(data.sales.summary.totalDue), 'Discount', formatCurrency(data.sales.summary.totalDiscount)],
                    ['Inventory Value', formatCurrency(data.inventory.summary.totalInventoryValue), 'Active Employees', data.employees.summary.activeEmployees],
                    ['Total Customers', data.customers.summary.totalCustomers, 'New Customers', data.customers.summary.newCustomers],
                  ].map((row, index) => <tr key={index} className="border-t border-slate-100 even:bg-slate-50/50">{row.map((cell, cellIndex) => <td key={cellIndex} className={cn('px-5 py-3 text-sm', cellIndex % 2 === 0 ? 'font-bold text-slate-500' : 'font-black text-slate-900')}>{cell}</td>)}</tr>)}
                </tbody>
              </table>
            </div>
          </div>

          {previewTables.map((table) => (
            <div key={table.title} className="bg-white rounded-[2rem] border border-slate-100 overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100"><h3 className="text-lg font-black text-slate-900">{table.title}</h3></div>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50"><tr>{table.columns.map((column) => <th key={column} className="px-5 py-3 text-[10px] font-black text-slate-400 uppercase tracking-widest whitespace-nowrap">{column.replace(/([A-Z])/g, ' $1')}</th>)}</tr></thead>
                  <tbody>
                    {table.rows.length ? table.rows.slice(0, 12).map((row: any, index: number) => <tr key={index} className="border-t border-slate-100 even:bg-slate-50/50">{table.columns.map((column) => <td key={column} className="px-5 py-3 text-xs font-bold text-slate-700 whitespace-nowrap">{renderCell(column, row[column])}</td>)}</tr>) : <tr><td colSpan={table.columns.length} className="px-5 py-8 text-center text-sm font-bold text-slate-400">No data available.</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-[2rem] border border-slate-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-slate-50 border-b border-slate-100">
                <tr>{columns.map((column) => <th key={column} onClick={() => setSortKey(column)} className="px-5 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest cursor-pointer whitespace-nowrap">{column.replace(/([A-Z])/g, ' $1')}</th>)}</tr>
              </thead>
              <tbody>
                {pageRows.length ? pageRows.map((row: any, index: number) => <tr key={index} className="border-b border-slate-50 hover:bg-slate-50/60">{columns.map((column) => <td key={column} className="px-5 py-4 text-xs font-bold text-slate-700 whitespace-nowrap">{column.toLowerCase().includes('type') ? String(flattenValue(row[column])).slice(0, 80) : column.toLowerCase().includes('amount') || column.toLowerCase().includes('value') || column.toLowerCase().includes('price') || column.toLowerCase().includes('sales') || column.toLowerCase().includes('paid') || column.toLowerCase().includes('due') || column.toLowerCase().includes('discount') ? formatCurrency(Number(row[column] || 0)) : String(flattenValue(row[column])).slice(0, 80)}</td>)}</tr>) : <tr><td colSpan={columns.length || 1} className="px-5 py-12 text-center text-sm font-bold text-slate-400">No report data for this date range.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="p-4 flex items-center justify-between text-xs font-bold text-slate-500">
            <span>{filteredRows.length} rows</span>
            <div className="flex items-center gap-2"><button disabled={page === 1} onClick={() => setPage(page - 1)} className="px-3 py-2 rounded-xl bg-slate-50 disabled:opacity-40">Previous</button><span>Page {page} of {totalPages}</span><button disabled={page === totalPages} onClick={() => setPage(page + 1)} className="px-3 py-2 rounded-xl bg-slate-50 disabled:opacity-40">Next</button></div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Reports;
