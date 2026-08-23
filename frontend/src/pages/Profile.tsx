// ============================================================
// Profile — Personal Account Settings
// ============================================================
// Allows the current user to manage their profile:
//   - View account info (name, email, role, shop)
//   - Update display name
//   - Upload/change profile picture (JPG/PNG, max 2MB)
//   - Change password (current + new + confirmation)
//
// API endpoints:
//   - GET /auth/me — current user profile (via AuthContext)
//   - PUT /auth/profile — update name
//   - PUT /auth/profile-picture — upload picture (data URL)
//   - PUT /auth/change-password — change password
// ============================================================

import React, { useEffect, useRef, useState } from 'react';
import { useAuth } from '../components/AuthContext';
import { API_BASE, api, getToken } from '../lib/apiClient';
import { User, Mail, Shield, Store, Save, Loader2, Key, Camera, CheckCircle2, AlertCircle, Calendar, Hash, ArrowRight } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from '../lib/utils';
import { useToast } from '../components/ToastContext';

const Profile: React.FC = () => {
  const { user, shop, refreshProfile } = useAuth();
  const { showToast } = useToast();

  // --------------------------------------------------------------
  // State
  // --------------------------------------------------------------
  const [name, setName] = useState(user?.name || '');           // Editable display name
  const [loading, setLoading] = useState(false);                 // Profile update loading
  const [pictureLoading, setPictureLoading] = useState(false);   // Picture upload loading
  const [profileImageUrl, setProfileImageUrl] = useState<string | null>(null); // Avatar blob URL
  const [passwordLoading, setPasswordLoading] = useState(false); // Password change loading
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false); // Password modal toggle
  const [passwordData, setPasswordData] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' }); // Password form
  const [message, setMessage] = useState({ type: '', text: '' }); // Inline success/error message
  const fileInputRef = useRef<HTMLInputElement | null>(null);     // Hidden file input ref

  // Sync name field when user data changes (e.g., after refreshProfile)
  useEffect(() => {
    setName(user?.name || '');
  }, [user?.name]);

  // --------------------------------------------------------------
  // Profile Image Loading
  // --------------------------------------------------------------
  // Fetches the profile picture as a blob and creates an object URL.
  // The `v` query param busts cache when the image changes.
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

  /** Validates and converts a profile picture file to a data URL payload */
  const fileToPayload = (file: File) => new Promise<{ name: string; dataUrl: string }>((resolve, reject) => {
    if (!['image/jpeg', 'image/png'].includes(file.type)) {
      reject(new Error('Use a JPG or PNG image.'));
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      reject(new Error('Profile picture must be 2 MB or smaller.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve({ name: file.name, dataUrl: String(reader.result) });
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });

  const initials = (user?.name || user?.email || 'User').split(' ').filter(Boolean).map((part) => part[0]).join('').slice(0, 2).toUpperCase() || 'U';

  // --------------------------------------------------------------
  // Form Handlers
  // --------------------------------------------------------------
  /** Updates the user's display name via API, then refreshes profile */
  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;
    setLoading(true);
    setMessage({ type: '', text: '' });
    try {
      await api.put('/auth/profile', { name });
      await refreshProfile(); // Re-fetch user data to update sidebar/header
      setMessage({ type: 'success', text: 'Profile updated successfully!' });
      showToast({ type: 'success', title: 'Profile updated', message: 'Your account information was saved.' });
      setTimeout(() => setMessage({ type: '', text: '' }), 3000);
    } catch (error: any) {
      const message = error.message || 'Failed to update profile.';
      setMessage({ type: 'error', text: message });
      showToast({ type: 'error', title: 'Could not update profile', message });
    } finally { setLoading(false); }
  };

  /** Uploads a new profile picture and refreshes the user profile */
  const handleProfilePicture = async (file?: File) => {
    if (!file) return;
    setPictureLoading(true);
    try {
      const payload = await fileToPayload(file);
      await api.put('/auth/profile-picture', { profilePicture: payload });
      await refreshProfile();
      showToast({ type: 'success', title: 'Profile picture updated', message: 'Your new image is now active.' });
    } catch (error: any) {
      showToast({ type: 'error', title: 'Upload failed', message: error.message || 'Could not upload the profile picture.' });
    } finally {
      setPictureLoading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // --------------------------------------------------------------
  // Password Change
  // --------------------------------------------------------------
  /** Changes the user's password after validating all fields */
  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordData.currentPassword || !passwordData.newPassword || !passwordData.confirmPassword) {
      showToast({ type: 'error', title: 'Missing password details', message: 'Enter your current password, new password, and confirmation.' });
      return;
    }
    if (passwordData.newPassword.length < 8) {
      showToast({ type: 'error', title: 'Password too short', message: 'New password must be at least 8 characters.' });
      return;
    }
    if (passwordData.newPassword !== passwordData.confirmPassword) {
      showToast({ type: 'error', title: 'Passwords do not match', message: 'Confirm password must match the new password.' });
      return;
    }
    if (passwordData.newPassword === passwordData.currentPassword) {
      showToast({ type: 'error', title: 'Choose a different password', message: 'New password cannot be identical to your current password.' });
      return;
    }

    setPasswordLoading(true);
    try {
      await api.put('/auth/change-password', passwordData);
      setPasswordData({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setIsPasswordModalOpen(false);
      showToast({ type: 'success', title: 'Password changed', message: 'Your password was updated successfully.' });
    } catch (error: any) {
      showToast({ type: 'error', title: 'Could not change password', message: error.message || 'Please check your current password and try again.' });
    } finally {
      setPasswordLoading(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8 font-sans selection:bg-blue-100 selection:text-blue-900">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="bg-white rounded-[2.5rem] border border-slate-100 shadow-[0_20px_50px_rgba(0,0,0,0.04)] overflow-hidden relative">
        <div className="h-48 bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 relative overflow-hidden">
          <div className="absolute inset-0 opacity-20 bg-[radial-gradient(circle_at_center,_var(--tw-gradient-stops))] from-white via-transparent to-transparent animate-pulse" />
          <div className="absolute -bottom-24 -right-24 w-64 h-64 bg-white/10 rounded-full blur-3xl" />
          <div className="absolute -top-24 -left-24 w-64 h-64 bg-blue-400/20 rounded-full blur-3xl" />
        </div>
        <div className="px-10 pb-10">
          <div className="relative -mt-16 mb-8 flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="flex flex-col md:flex-row md:items-end gap-6">
              <div className="relative group">
                <div className="w-32 h-32 bg-white rounded-3xl shadow-2xl flex items-center justify-center text-blue-600 text-4xl font-black border-4 border-white overflow-hidden">
                  {profileImageUrl ? <img src={profileImageUrl} alt={user?.name || 'User'} className="w-full h-full object-cover" /> : initials}
                </div>
                <input ref={fileInputRef} type="file" accept="image/jpeg,image/png" className="hidden" onChange={(e) => handleProfilePicture(e.target.files?.[0])} />
                <button type="button" disabled={pictureLoading} onClick={() => fileInputRef.current?.click()} className="absolute bottom-2 right-2 w-10 h-10 bg-blue-600 text-white rounded-xl flex items-center justify-center shadow-lg hover:bg-blue-700 transition-all active:scale-90 opacity-0 group-hover:opacity-100 translate-y-2 group-hover:translate-y-0 disabled:opacity-60">{pictureLoading ? <Loader2 className="animate-spin" size={18} /> : <Camera size={18} />}</button>
              </div>
              <div className="pb-2">
                <h2 className="text-3xl font-black text-slate-900 tracking-tight">{user?.name}</h2>
                <div className="flex items-center gap-3 mt-2">
                  <div className="flex items-center gap-1.5 px-3 py-1 bg-blue-50 text-blue-600 rounded-full text-[10px] font-black uppercase tracking-widest border border-blue-100"><Shield size={12} strokeWidth={2.5} />{user?.role === 'admin' ? 'Administrator' : 'Employee'}</div>
                  <div className="flex items-center gap-1.5 px-3 py-1 bg-slate-50 text-slate-500 rounded-full text-[10px] font-black uppercase tracking-widest border border-slate-100"><Mail size={12} strokeWidth={2.5} />{user?.email}</div>
                </div>
              </div>
            </div>
            {shop && (
              <div className="flex items-center gap-4 bg-slate-50 p-4 rounded-2xl border border-slate-100">
                <div className="w-12 h-12 bg-white rounded-xl shadow-sm flex items-center justify-center text-blue-600"><Store size={24} strokeWidth={1.5} /></div>
                <div><p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Connected Shop</p><p className="text-sm font-bold text-slate-900">{shop.name}</p></div>
              </div>
            )}
          </div>
        </div>
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 }} className="lg:col-span-2 space-y-8">
          <div className="bg-white rounded-[2.5rem] border border-slate-100 shadow-[0_10px_30px_rgba(0,0,0,0.02)] p-10">
            <div className="flex items-center justify-between mb-8">
              <div><h3 className="text-2xl font-black text-slate-900 tracking-tight">Account Settings</h3><p className="text-slate-400 font-medium text-sm mt-1">Update your personal information and preferences.</p></div>
              <div className="w-12 h-12 bg-blue-50 rounded-2xl flex items-center justify-center text-blue-600"><User size={24} strokeWidth={1.5} /></div>
            </div>
            <form onSubmit={handleUpdate} className="space-y-6">
              <AnimatePresence mode="wait">
                {message.text && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className={cn("p-4 rounded-2xl text-sm font-bold flex items-center gap-3 border", message.type === 'success' ? 'bg-green-50 text-green-700 border-green-100' : 'bg-rose-50 text-rose-700 border-rose-100')}>
                    {message.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}{message.text}
                  </motion.div>
                )}
              </AnimatePresence>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2"><label className="text-[11px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Full Name</label><div className="relative group"><User className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-blue-600 transition-colors" size={18} /><input type="text" value={name} onChange={(e) => setName(e.target.value)} className="w-full pl-12 pr-5 py-4 bg-slate-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all text-slate-900 font-semibold placeholder:text-slate-300" placeholder="Your Name" /></div></div>
                <div className="space-y-2"><label className="text-[11px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Email Address</label><div className="relative group"><Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-300" size={18} /><input type="email" disabled value={user?.email} className="w-full pl-12 pr-5 py-4 bg-slate-50 border-2 border-transparent rounded-2xl text-slate-400 font-semibold cursor-not-allowed opacity-70" /></div><p className="text-[10px] text-slate-400 font-bold italic ml-1">Read-only field. Contact admin to change.</p></div>
              </div>
              <div className="pt-6 flex items-center gap-4">
                <button type="submit" disabled={loading} className="flex items-center gap-2 px-8 py-4 bg-blue-600 text-white rounded-2xl text-sm font-bold hover:bg-blue-700 transition-all shadow-lg shadow-blue-200 disabled:opacity-50 active:scale-[0.98]">{loading ? <Loader2 className="animate-spin" size={20} /> : <Save size={20} />} Update Profile</button>
                <button type="button" onClick={() => setIsPasswordModalOpen(true)} className="flex items-center gap-2 px-6 py-4 bg-slate-50 text-slate-600 rounded-2xl text-sm font-bold hover:bg-slate-100 transition-all border border-slate-100"><Key size={18} /> Change Password</button>
              </div>
            </form>
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.2 }} className="space-y-8">
          <div className="bg-white rounded-[2.5rem] border border-slate-100 shadow-[0_10px_30px_rgba(0,0,0,0.02)] p-8 overflow-hidden relative group">
            <div className="absolute top-0 right-0 p-6 opacity-5 group-hover:opacity-10 transition-opacity"><Store size={80} strokeWidth={1} /></div>
            <h3 className="text-lg font-black text-slate-900 tracking-tight mb-6">Shop Details</h3>
            <div className="space-y-6">
              <div className="flex items-start gap-4"><div className="w-12 h-12 bg-indigo-50 rounded-2xl flex items-center justify-center text-indigo-600 shrink-0"><Store size={24} strokeWidth={1.5} /></div><div><p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Business Name</p><p className="text-base font-black text-slate-900">{shop?.name}</p></div></div>
              <div className="flex items-start gap-4"><div className="w-12 h-12 bg-violet-50 rounded-2xl flex items-center justify-center text-violet-600 shrink-0"><Calendar size={24} strokeWidth={1.5} /></div><div><p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Member Since</p><p className="text-base font-black text-slate-900">{shop?.createdAt ? new Date(shop.createdAt).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }) : 'N/A'}</p></div></div>
              <div className="pt-6 border-t border-slate-100"><div className="flex items-center gap-2 mb-3"><Hash size={14} className="text-slate-400" /><p className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Unique Shop ID</p></div><div className="bg-slate-50 p-4 rounded-2xl border border-slate-100 group/id relative"><code className="text-xs font-mono text-slate-600 break-all leading-relaxed">{shop?.id}</code></div></div>
            </div>
          </div>
          {/* <div className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-[2.5rem] p-8 text-white relative overflow-hidden">
            <div className="absolute top-0 right-0 p-4 opacity-10"><Shield size={100} strokeWidth={1} /></div>
            <h4 className="text-lg font-black tracking-tight mb-2">Security Tip</h4>
            <p className="text-slate-400 text-sm font-medium leading-relaxed">Keep your account secure by using a strong password and never sharing your login credentials with anyone.</p>
            <button className="mt-6 text-blue-400 text-xs font-black uppercase tracking-widest hover:text-blue-300 transition-colors flex items-center gap-2">Learn More <ArrowRight size={14} /></button>
          </div> */}
        </motion.div>
      </div>
      <AnimatePresence>
        {isPasswordModalOpen && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsPasswordModalOpen(false)} className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" />
            <motion.div initial={{ opacity: 0, scale: 0.95, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 20 }} className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-md overflow-hidden relative z-10 border border-white">
              <div className="px-8 py-6 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
                <div><h3 className="text-2xl font-black text-slate-900 tracking-tight">Change Password</h3><p className="text-xs font-bold text-slate-400 uppercase tracking-widest mt-1">Account Security</p></div>
                <button onClick={() => setIsPasswordModalOpen(false)} className="w-10 h-10 flex items-center justify-center text-slate-400 hover:text-slate-900 hover:bg-white rounded-xl transition-all shadow-sm">×</button>
              </div>
              <form onSubmit={handlePasswordChange} className="p-8 space-y-5">
                {[
                  ['currentPassword', 'Current Password'],
                  ['newPassword', 'New Password'],
                  ['confirmPassword', 'Confirm New Password'],
                ].map(([field, label]) => (
                  <div className="space-y-2" key={field}>
                    <label className="text-[11px] font-bold text-slate-400 uppercase tracking-[0.2em] ml-1">{label}</label>
                    <input type="password" value={(passwordData as any)[field]} onChange={(e) => setPasswordData({ ...passwordData, [field]: e.target.value })} className="w-full px-5 py-4 bg-slate-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 transition-all text-slate-900 font-semibold placeholder:text-slate-300" />
                  </div>
                ))}
                <div className="pt-4 flex items-center justify-end gap-3">
                  <button type="button" onClick={() => setIsPasswordModalOpen(false)} className="px-6 py-4 text-sm font-bold text-slate-500 hover:bg-slate-50 rounded-2xl transition-all">Cancel</button>
                  <button type="submit" disabled={passwordLoading} className="flex items-center gap-2 px-8 py-4 bg-blue-600 text-white text-sm font-bold rounded-2xl hover:bg-blue-700 transition-all shadow-lg shadow-blue-200 disabled:opacity-50">{passwordLoading ? <Loader2 className="animate-spin" size={20} /> : <Key size={18} />} Save Password</button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default Profile;
