// ============================================================
// Layout — Main App Shell (Sidebar + Header + Content)
// ============================================================
// Wraps all authenticated pages via React Router's <Outlet />.
// Provides:
//   - Left sidebar navigation (hidden on mobile, shown on md+)
//   - Top header with page title, notifications bell, and user avatar
//   - Mobile bottom navigation bar (4 quick-access items)
//   - Notification panel with unread count, mark-read, and auto-refresh
//   - Animated page transitions via framer-motion
// ============================================================

import React, { useEffect, useRef, useState } from 'react';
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
  Truck,
  CheckCheck
} from 'lucide-react';
import { useAuth } from './AuthContext';
import { cn } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import { API_BASE, api, getToken } from '../lib/apiClient';
import { AppNotification } from '../types';
import { useToast } from './ToastContext';

const Layout: React.FC = () => {
  const { user, shop, loading, logout } = useAuth();
  const { showToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  // --------------------------------------------------------------
  // State
  // --------------------------------------------------------------
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false); // Mobile sidebar toggle
  const [scrolled, setScrolled] = useState(false);                 // Header background blur on scroll
  const [profileImageUrl, setProfileImageUrl] = useState<string | null>(null); // User's avatar URL
  const [notificationsOpen, setNotificationsOpen] = useState(false); // Notification dropdown toggle
  const [notifications, setNotifications] = useState<AppNotification[]>([]);  // All notifications
  const [unreadCount, setUnreadCount] = useState(0);               // Badge count for unread
  const [notificationsLoading, setNotificationsLoading] = useState(false); // Loading state for panel
  const mainScrollRef = useRef<HTMLElement | null>(null);           // Ref for scroll-based header effect

  /** Clears auth state and redirects to login page */
  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  /**
   * Sidebar navigation items — defines all available routes.
   * Items with `adminOnly: true` are hidden from non-admin users.
   * Active item is highlighted with a blue background and animation.
   */
  const navItems = [
    { name: 'Dashboard', path: '/', icon: LayoutDashboard },
    { name: 'Inventory', path: '/inventory', icon: Package },
    { name: 'POS (Sales)', path: '/pos', icon: ShoppingCart },
    { name: 'Sales History', path: '/sales', icon: History },
    { name: 'Customers', path: '/customers', icon: Users },
    { name: 'Deliveries', path: '/deliveries', icon: Truck },
    { name: 'Reports', path: '/reports', icon: TrendingUp },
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

  // --------------------------------------------------------------
  // Profile Image Loading
  // --------------------------------------------------------------
  // Fetches the user's profile picture as a blob and creates an object URL.
  // The `v` query param uses the profilePictureKey to bust browser cache.
  // Object URL is revoked on cleanup to prevent memory leaks.
  useEffect(() => {
    let objectUrl: string | null = null;
    const loadProfileImage = async () => {
      if (!user?.profilePictureKey) {
        setProfileImageUrl(null);
        return;
      }
      try {
        const token = getToken();
        const version = encodeURIComponent(user.profilePictureKey);
        const response = await fetch(`${API_BASE}/auth/profile-picture?v=${version}`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          cache: 'no-store',
        });
        if (!response.ok) throw new Error('Profile image failed to load.');
        objectUrl = URL.createObjectURL(await response.blob());
        setProfileImageUrl(objectUrl);
      } catch {
        setProfileImageUrl(null);
      }
    };
    loadProfileImage();
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [user?.profilePictureKey]);

  // --------------------------------------------------------------
  // Notifications
  // --------------------------------------------------------------
  // Fetches notifications from the API. The `quiet` flag suppresses
  // error toasts and loading spinners during background polling.
  const fetchNotifications = async (quiet = false) => {
    if (!user?.id) return;
    if (!quiet) setNotificationsLoading(true);
    try {
      const data = await api.get<{ notifications: AppNotification[]; unreadCount: number }>('/notifications');
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);
    } catch (error: any) {
      if (!quiet) {
        showToast({ type: 'error', title: 'Notifications unavailable', message: error.message || 'Could not load notifications.' });
      }
    } finally {
      if (!quiet) setNotificationsLoading(false);
    }
  };

  // Poll notifications every 60 seconds for real-time updates.
  // Initial fetch is quiet (no loading spinners or error toasts).
  useEffect(() => {
    fetchNotifications(true);
    const timer = window.setInterval(() => fetchNotifications(true), 60000);
    return () => window.clearInterval(timer);
  }, [user?.id]);

  /**
   * Marks a single notification as read and navigates to its link.
   * Decrements unread count only if it was previously unread.
   */
  const markRead = async (notification: AppNotification) => {
    try {
      await api.put(`/notifications/${notification.id}/read`);
      setNotifications((current) => current.map((item) => item.id === notification.id ? { ...item, readAt: item.readAt || new Date().toISOString() } : item));
      setUnreadCount((count) => Math.max(0, count - (notification.readAt ? 0 : 1)));
      if (notification.linkPath) {
        setNotificationsOpen(false);
        navigate(notification.linkPath);
      }
    } catch {
      showToast({ type: 'error', title: 'Notification not updated', message: 'Please try again.' });
    }
  };

  /** Marks all notifications as read in a single API call */
  const markAllRead = async () => {
    try {
      await api.put('/notifications/read-all');
      setNotifications((current) => current.map((item) => ({ ...item, readAt: item.readAt || new Date().toISOString() })));
      setUnreadCount(0);
    } catch {
      showToast({ type: 'error', title: 'Notifications not updated', message: 'Please try again.' });
    }
  };

  /** Converts an ISO date string to a human-readable relative time (e.g., "5 min ago") */
  const relativeTime = (value: string) => {
    const diff = Date.now() - new Date(value).getTime();
    const minutes = Math.max(0, Math.round(diff / 60000));
    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes} min ago`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `${hours} hr ago`;
    return `${Math.round(hours / 24)} day ago`;
  };

  /**
   * Avatar component — shows profile image if available, otherwise user initials.
   * Used in sidebar and header with 'sm' or 'md' size variants.
   */
  const Avatar = ({ size = 'md' }: { size?: 'sm' | 'md' }) => (
    <div className={cn(
      'shrink-0 bg-gradient-to-br from-blue-600 to-indigo-600 rounded-xl flex items-center justify-center text-white font-black shadow-inner overflow-hidden',
      size === 'sm' ? 'w-9 h-9 text-xs' : 'w-10 h-10 text-sm'
    )}>
      {profileImageUrl ? <img src={profileImageUrl} alt={displayName} className="w-full h-full object-cover" /> : initials}
    </div>
  );

  // Filter nav items based on user role — admin-only items are hidden for employees
  const filteredNavItems = navItems.filter(item => !item.adminOnly || user?.role === 'admin');
  // Determine which nav item matches the current URL for active styling
  const activeItem = navItems.find(item => item.path === location.pathname) || navItems[0];

  const mobileNavItems = [
    { name: 'Home', path: '/', icon: LayoutDashboard },
    { name: 'Inventory', path: '/inventory', icon: Package },
    { name: 'POS', path: '/pos', icon: ShoppingCart },
    { name: 'Profile', path: '/profile', icon: UserCircle },
  ];

  return (
    <div className="h-screen overflow-hidden bg-[#F8FAFC] font-sans selection:bg-blue-100 selection:text-blue-900">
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
        "fixed inset-y-0 left-0 z-50 w-72 h-screen bg-white border-r border-slate-200/60 transform transition-all duration-300 ease-in-out md:translate-x-0 shadow-2xl shadow-slate-200/50 md:shadow-none",
        isMobileMenuOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <div className="h-full min-h-0 flex flex-col">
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
          <nav className="flex-1 min-h-0 px-4 space-y-1.5 overflow-y-auto scrollbar-hide">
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
                <Avatar />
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
      <div className="h-screen min-w-0 overflow-hidden md:ml-72 flex flex-col">
        {/* Header */}
        <header className={cn(
          "relative z-30 h-20 shrink-0 flex items-center justify-between px-6 md:px-10 transition-all duration-300",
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
              <button onClick={() => { setNotificationsOpen((open) => !open); fetchNotifications(); }} className="p-2.5 text-slate-500 hover:bg-slate-100 rounded-xl transition-colors relative focus:outline-none focus:ring-4 focus:ring-blue-500/10">
                <Bell size={20} />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 bg-rose-500 border-2 border-white rounded-full text-[10px] leading-4 text-white font-black text-center">{unreadCount > 9 ? '9+' : unreadCount}</span>
                )}
              </button>
              <AnimatePresence>
                {notificationsOpen && (
                  <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} className="absolute right-4 md:right-10 top-16 w-[min(24rem,calc(100vw-2rem))] bg-white rounded-3xl border border-slate-100 shadow-2xl shadow-slate-200/70 overflow-hidden z-50">
                    <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
                      <div><p className="text-sm font-black text-slate-900">Notifications</p><p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">{unreadCount} unread</p></div>
                      <button onClick={markAllRead} disabled={unreadCount === 0} className="flex items-center gap-1.5 text-[11px] font-black text-blue-600 disabled:text-slate-300 hover:text-blue-700"><CheckCheck size={14} /> Mark all</button>
                    </div>
                    <div className="max-h-96 overflow-y-auto">
                      {notificationsLoading ? (
                        <div className="p-5 space-y-3">{[1, 2, 3].map((item) => <div key={item} className="h-16 rounded-2xl bg-slate-100 animate-pulse" />)}</div>
                      ) : notifications.length === 0 ? (
                        <div className="p-8 text-center text-sm font-bold text-slate-400">No new notifications</div>
                      ) : notifications.map((notification) => (
                        <button key={notification.id} onClick={() => markRead(notification)} className={cn('w-full text-left px-5 py-4 border-b border-slate-100 last:border-0 hover:bg-slate-50 transition-colors', !notification.readAt && 'bg-blue-50/60')}>
                          <div className="flex items-start gap-3">
                            <span className={cn('mt-1 w-2.5 h-2.5 rounded-full shrink-0', notification.readAt ? 'bg-slate-200' : 'bg-blue-600')} />
                            <div className="min-w-0">
                              <p className="text-sm font-black text-slate-900 truncate">{notification.title}</p>
                              <p className="text-xs font-semibold text-slate-500 line-clamp-2 mt-0.5">{notification.message}</p>
                              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mt-2">{relativeTime(notification.createdAt)}</p>
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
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
              <Avatar size="sm" />
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main
          ref={mainScrollRef}
          onScroll={(event) => setScrolled(event.currentTarget.scrollTop > 20)}
          className="flex-1 min-h-0 overflow-y-auto p-4 pb-24 md:p-10"
        >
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
