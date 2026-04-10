import React, { createContext, useContext, useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { UserProfile, Shop } from '../types';
import { handleFirestoreError, OperationType } from '../lib/utils';

interface AuthContextType {
  user: { uid: string; email: string } | null;
  profile: UserProfile | null;
  shop: Shop | null;
  loading: boolean;
  isAuthReady: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  profile: null,
  shop: null,
  loading: true,
  isAuthReady: false,
  login: async () => {},
  logout: () => {},
});

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<{ uid: string; email: string } | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [shop, setShop] = useState<Shop | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAuthReady, setIsAuthReady] = useState(false);

  const fetchProfileAndShop = async (uid: string) => {
    try {
      const userPath = `users/${uid}`;
      const profileDoc = await getDoc(doc(db, 'users', uid)).catch(err => {
        handleFirestoreError(err, OperationType.GET, userPath);
        throw err;
      });

      if (profileDoc.exists()) {
        const profileData = profileDoc.data() as UserProfile;
        setProfile(profileData);
        setUser({ uid, email: profileData.email });
        
        const shopPath = `shops/${profileData.shopId}`;
        const shopDoc = await getDoc(doc(db, 'shops', profileData.shopId)).catch(err => {
          handleFirestoreError(err, OperationType.GET, shopPath);
          throw err;
        });

        if (shopDoc.exists()) {
          setShop({ id: shopDoc.id, ...shopDoc.data() } as Shop);
        }
      } else {
        // If profile doesn't exist, clear session
        localStorage.removeItem('pharmacy_userId');
        setUser(null);
        setProfile(null);
        setShop(null);
      }
    } catch (error) {
      console.error("Error fetching profile/shop:", error);
      setUser(null);
      setProfile(null);
      setShop(null);
    }
  };

  useEffect(() => {
    const storedUserId = localStorage.getItem('pharmacy_userId');
    if (storedUserId) {
      fetchProfileAndShop(storedUserId).finally(() => {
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
      // Query Firestore for user with matching email and password
      const { collection, query, where, getDocs } = await import('firebase/firestore');
      const q = query(collection(db, 'users'), where('email', '==', email), where('password', '==', password));
      const querySnapshot = await getDocs(q);

      if (querySnapshot.empty) {
        throw new Error("Invalid email or password.");
      }

      const userDoc = querySnapshot.docs[0];
      const uid = userDoc.id;
      localStorage.setItem('pharmacy_userId', uid);
      await fetchProfileAndShop(uid);
    } catch (error) {
      console.error("Login error:", error);
      throw error;
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    localStorage.removeItem('pharmacy_userId');
    setUser(null);
    setProfile(null);
    setShop(null);
  };

  return (
    <AuthContext.Provider value={{ user, profile, shop, loading, isAuthReady, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
