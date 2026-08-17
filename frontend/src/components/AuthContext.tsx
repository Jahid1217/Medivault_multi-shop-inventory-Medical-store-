import React, { createContext, useContext, useEffect, useState } from 'react';
import { api, setToken, clearToken, hasToken } from '../lib/apiClient';
import { UserProfile, Shop } from '../types';

interface AuthContextType {
  user: UserProfile | null;
  shop: Shop | null;
  loading: boolean;
  isAuthReady: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  shop: null,
  loading: true,
  isAuthReady: false,
  login: async () => {},
  logout: () => {},
  refreshProfile: async () => {},
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [shop, setShop] = useState<Shop | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAuthReady, setIsAuthReady] = useState(false);

  const fetchProfile = async () => {
    try {
      const data = await api.get<{ user: UserProfile; shop: Shop }>('/auth/me');
      setUser(data.user);
      setShop(data.shop);
    } catch {
      clearToken();
      setUser(null);
      setShop(null);
    }
  };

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

  const login = async (email: string, password: string) => {
    setLoading(true);
    try {
      const data = await api.post<{ token: string; user: UserProfile; shop: Shop }>('/auth/login', {
        email,
        password,
      });
      setToken(data.token);
      setUser(data.user);
      setShop(data.shop);
    } catch (error) {
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    clearToken();
    setUser(null);
    setShop(null);
  };

  return (
    <AuthContext.Provider value={{ user, shop, loading, isAuthReady, login, logout, refreshProfile: fetchProfile }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
