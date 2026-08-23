// ============================================================
// AuthContext — Authentication State Management
// ============================================================
// Provides global authentication state via React Context.
// Handles:
//   - Storing current user and shop data
//   - Login/logout operations (token management + API calls)
//   - Auto-restoring session on page load (reads token from localStorage)
//   - Profile refresh (re-fetches user data from /auth/me)
//
// All components access auth state via the useAuth() hook.
// ============================================================

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, setToken, clearToken, hasToken } from '../lib/apiClient';
import { UserProfile, Shop } from '../types';

/** Shape of the auth context — exposed to all consuming components */
interface AuthContextType {
  user: UserProfile | null;   // Current authenticated user (null if logged out)
  shop: Shop | null;          // The user's pharmacy shop
  loading: boolean;           // True while auth state is being determined or login is in progress
  isAuthReady: boolean;       // True after initial auth check is complete (avoids flash of login page)
  login: (email: string, password: string) => Promise<void>;
  loginWithRecoveryToken: (token: string) => Promise<void>;
  logout: () => void;
  refreshProfile: () => Promise<void>; // Re-fetches user data (e.g., after profile update)
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  shop: null,
  loading: true,
  isAuthReady: false,
  login: async () => {},
  loginWithRecoveryToken: async () => {},
  logout: () => {},
  refreshProfile: async () => {},
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [shop, setShop] = useState<Shop | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAuthReady, setIsAuthReady] = useState(false);

/** Fetches the current user's profile from the API. Clears auth on failure. */
  const fetchProfile = async () => {
    try {
      const data = await api.get<{ user: UserProfile; shop: Shop }>('/auth/me');
      setUser(data.user);
      setShop(data.shop);
    } catch {
      // Token is invalid or expired — clear it
      clearToken();
      setUser(null);
      setShop(null);
    }
  };

  // On mount: if a token exists, validate it by fetching the profile.
  // This auto-restores the session after page refresh.
  useEffect(() => {
    if (hasToken()) {
      fetchProfile().finally(() => {
        setLoading(false);
        setIsAuthReady(true);
      });
    } else {
      setLoading(false);
      setIsAuthReady(true);
    }
  }, []);

/**
   * Authenticates the user with email/password.
   * On success: stores JWT, sets user/shop state.
   * On failure: re-throws error (login page shows toast).
   */
  const login = async (email: string, password: string) => {
    setLoading(true);
    try {
      const data = await api.post<{ token: string; user: UserProfile; shop: Shop }>('/auth/login', {
        email,
        password,
      });
      setToken(data.token);  // Persist JWT in localStorage
      setUser(data.user);
      setShop(data.shop);
    } catch (error) {
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const loginWithRecoveryToken = useCallback(async (token: string) => {
    setLoading(true);
    try {
      const data = await api.post<{ token: string; user: UserProfile; shop: Shop }>('/auth/recovery-login', {
        token,
      });
      setToken(data.token);
      setUser(data.user);
      setShop(data.shop);
    } catch (error) {
      throw error;
    } finally {
      setLoading(false);
    }
  }, []);

  /** Clears all auth state and removes the JWT token */
  const logout = () => {
    clearToken();
    setUser(null);
    setShop(null);
  };

  return (
    <AuthContext.Provider value={{ user, shop, loading, isAuthReady, login, loginWithRecoveryToken, logout, refreshProfile: fetchProfile }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
