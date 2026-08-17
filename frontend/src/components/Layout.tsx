import React, { useState, useEffect } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { 
  LayoutDashboard, 
  Package, 
  ShoppingCart, 
  Users, 
  UserCircle, 
  LogOut, 
  Menu, 
  X,
  TrendingUp,
  History,
  ClipboardList,
  ChevronRight,
  Bell,
  Truck
} from 'lucide-react';
import { useAuth } from './AuthContext';
import { cn } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';

const Layout: React.FC = () => {
  const { user, shop, loading, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const navItems = [
    { name: 'Dashboard', path: '/', icon: LayoutDashboard },
    { name: 'Inventory', path: '/inventory', icon: Package },
    { name: 'POS (Sales)', path: '/pos', icon: ShoppingCart },
    { name: 'Sales History', path: '/sales', icon: History },
    { name: 'Customers', path: '/customers', icon: Users },
    { name: 'Deliveries', path: '/deliveries', icon: Truck },
    { name: 'Employees', path: '/employees', icon: UserCircle, adminOnly: true },
    { name: 'Audit Records', path: '/audit-logs', icon: ClipboardList, adminOnly: true },
    { name: 'Profile', path: '/profile', icon: UserCircle },
  ];

  const displayName = user?.name || user?.email || 'User';
  const displayRole = user?.role === 'admin' ? 'Administrator' : user?.role ? 'Pharmacist' : user?.email || '';
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || 'U';

  const filteredNavItems = navItems.filter(item => !item.adminOnly || user?.role === 'admin');
  const activeItem = navItems.find(item => item.path === location.pathname) || navItems[0];

  const mobileNavItems = [
    { name: 'Home', path: '/', icon: LayoutDashboard },
    { name: 'Inventory', path: '/inventory', icon: Package },
    { name: 'POS', path: '/pos', icon: ShoppingCart },
    { name: 'Profile', path: '/profile', icon: UserCircle },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col md:flex-row font-sans selection:bg-blue-100 selection:text-blue-900 pb-20 md:pb-0">
      {/* Mobile Overlay */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setIsMobileMenuOpen(false)}
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-40 md:hidden"
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <aside className={cn(
        "fixed inset-y-0 left-0 z-50 w-72 bg-white border-r border-slate-200/60 transform transition-all duration-300 ease-in-out md:relative md:translate-x-0 shadow-2xl shadow-slate-200/50 md:shadow-none",
        isMobileMenuOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <div className="h-full flex flex-col">
          {/* Logo Section */}
          <div className="p-8 flex items-center gap-4">
            <div className="w-12 h-12 bg-gradient-to-br from-blue-600 to-indigo-700 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-blue-200 transform hover:rotate-3 transition-transform">
              <Package size={28} strokeWidth={1.5} />
            </div>
            <div className="flex flex-col">
              <h1 className="text-xl font-black text-slate-900 tracking-tight leading-none">MediVault</h1>
              <span className="text-[10px] font-bold text-blue-600 uppercase tracking-[0.2em] mt-1">Professional</span>
            </div>
          </div>

          {/* Shop Info Card */}
          <div className="px-6 mb-6">
            <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">Current Pharmacy</p>
              <p className="text-sm font-bold text-slate-700 truncate">{shop?.name || 'Loading...'}</p>
            </div>
          </div>

          {/* Navigation */}
          <nav className="flex-1 px-4 space-y-1.5 overflow-y-auto scrollbar-hide">
            {filteredNavItems.map((item) => {
              const isActive = location.pathname === item.path;
              return (
                <Link
                  key={item.path}
                  to={item.path}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={cn(
                    "group flex items-center gap-3 px-4 py-3.5 rounded-2xl text-sm font-bold transition-all duration-200 relative overflow-hidden",
                    isActive
                      ? "bg-blue-600 text-white shadow-lg shadow-blue-200 translate-x-1"
                      : "text-slate-500 hover:bg-slate-50 hover:text-slate-900 hover:translate-x-1"
                  )}
                >
                  <item.icon size={20} strokeWidth={isActive ? 2.5 : 2} className={cn(
                    "transition-transform group-hover:scale-110",
                    isActive ? "text-white" : "text-slate-400 group-hover:text-blue-600"
                  )} />
                  <span className="flex-1">{item.name}</span>
                  {isActive && (
                    <motion.div
                      layoutId="activeNav"
                      className="absolute right-2 w-1.5 h-1.5 bg-white rounded-full"
                    />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* User Profile Section */}
          <div className="p-6 mt-auto border-t border-slate-100">
            {loading ? (
              <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-100 mb-4">
                <div className="w-10 h-10 rounded-xl bg-slate-200 animate-pulse" />
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="h-3 w-28 rounded-full bg-slate-200 animate-pulse" />
                  <div className="h-2.5 w-20 rounded-full bg-slate-200 animate-pulse" />
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-2xl border border-slate-100 mb-4 overflow-hidden">
                <div className="w-10 h-10 shrink-0 bg-gradient-to-br from-blue-600 to-indigo-600 rounded-xl flex items-center justify-center text-white font-black text-sm shadow-inner">
                  {initials}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-slate-900 truncate">{displayName}</p>
                  <p className="text-[11px] font-bold text-slate-500 truncate">{displayRole || user?.email || 'Pharmacist'}</p>
                </div>
              </div>
            )}
            <button
              onClick={handleLogout}
              className="w-full flex items-center justify-center gap-3 px-4 py-3.5 rounded-2xl text-sm font-bold text-rose-600 hover:bg-rose-50 focus:bg-rose-50 focus:outline-none focus:ring-4 focus:ring-rose-500/10 transition-all border border-transparent hover:border-rose-100 focus:border-rose-100 group"
            >
              <LogOut size={20} className="group-hover:-translate-x-1 transition-transform" />
              Logout Session
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Header */}
        <header className={cn(
          "sticky top-0 z-30 h-20 flex items-center justify-between px-6 md:px-10 transition-all duration-300",
          scrolled ? "bg-white/80 backdrop-blur-md border-b border-slate-200/60 shadow-sm" : "bg-transparent"
        )}>
          <div className="flex items-center gap-6">
            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="p-2.5 -ml-2.5 text-slate-600 md:hidden hover:bg-slate-100 rounded-xl transition-colors"
            >
              {isMobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
            
            <div className="hidden md:flex items-center gap-3">
              <div className="p-2 bg-white rounded-xl border border-slate-200 shadow-sm">
                <activeItem.icon size={20} className="text-blue-600" />
              </div>
              <div>
                <h2 className="text-lg font-black text-slate-900 tracking-tight">{activeItem.name}</h2>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Management Console</p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <button className="p-2.5 text-slate-500 hover:bg-slate-100 rounded-xl transition-colors relative">
                <Bell size={20} />
                <span className="absolute top-2 right-2 w-2 h-2 bg-rose-500 border-2 border-white rounded-full" />
              </button>
              <div className="h-8 w-[1px] bg-slate-200 mx-1 hidden sm:block" />
              <div className="hidden sm:flex items-center gap-3 pl-2">
                <div className="text-right">
                  <p className="text-xs font-bold text-slate-900 max-w-40 truncate">{displayName}</p>
                  <p className="text-[10px] font-bold text-green-600 uppercase tracking-widest flex items-center gap-1 justify-end">
                    <span className="w-1 h-1 bg-green-500 rounded-full animate-pulse" />
                    Online
                  </p>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-y-auto p-4 md:p-10">
          <AnimatePresence mode="wait">
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3 }}
              className="max-w-[1600px] mx-auto w-full"
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Mobile Bottom Navigation */}
        <nav className="fixed bottom-0 left-0 right-0 z-40 bg-white/80 backdrop-blur-xl border-t border-slate-200/60 px-6 py-3 flex items-center justify-between md:hidden shadow-[0_-10px_25px_-5px_rgba(0,0,0,0.05)]">
          {mobileNavItems.map((item) => {
            const isActive = location.pathname === item.path;
            return (
              <Link
                key={item.path}
                to={item.path}
                className={cn(
                  "flex flex-col items-center gap-1 transition-all duration-300 relative",
                  isActive ? "text-blue-600 scale-110" : "text-slate-400 hover:text-slate-600"
                )}
              >
                <div className={cn(
                  "p-2 rounded-xl transition-all duration-300",
                  isActive ? "bg-blue-50" : "bg-transparent"
                )}>
                  <item.icon size={20} strokeWidth={isActive ? 2.5 : 2} />
                </div>
                <span className="text-[10px] font-black uppercase tracking-tighter">{item.name}</span>
                {isActive && (
                  <motion.div
                    layoutId="mobileActiveNav"
                    className="absolute -top-3 w-1 h-1 bg-blue-600 rounded-full"
                  />
                )}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
};

export default Layout;
