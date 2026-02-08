import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiGet, apiPost, setAuthToken } from './api';

type User = {
  id: string;
  email: string;
  username: string;
  created_at: string;
};

type AuthContextType = {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, username: string) => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType>({
  user: null,
  token: null,
  loading: true,
  login: async () => {},
  register: async () => {},
  logout: async () => {},
});

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadToken = useCallback(async () => {
    try {
      const saved = await AsyncStorage.getItem('runbound_token');
      if (saved) {
        setAuthToken(saved);
        const res = await apiGet('/auth/me');
        if (res.ok) {
          setUser(res.data);
          setToken(saved);
        } else {
          await AsyncStorage.removeItem('runbound_token');
          setAuthToken(null);
        }
      }
    } catch (e) {
      console.error('Failed to load token:', e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadToken();
  }, [loadToken]);

  const login = async (email: string, password: string) => {
    const res = await apiPost('/auth/login', { email, password });
    if (!res.ok) {
      throw new Error(res.data?.detail || 'Login failed');
    }
    const { access_token, user: userData } = res.data;
    await AsyncStorage.setItem('runbound_token', access_token);
    setAuthToken(access_token);
    setToken(access_token);
    setUser(userData);
  };

  const register = async (email: string, password: string, username: string) => {
    const res = await apiPost('/auth/register', { email, password, username });
    if (!res.ok) {
      throw new Error(res.data?.detail || 'Registration failed');
    }
    const { access_token, user: userData } = res.data;
    await AsyncStorage.setItem('runbound_token', access_token);
    setAuthToken(access_token);
    setToken(access_token);
    setUser(userData);
  };

  const logout = async () => {
    await AsyncStorage.removeItem('runbound_token');
    setAuthToken(null);
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}
