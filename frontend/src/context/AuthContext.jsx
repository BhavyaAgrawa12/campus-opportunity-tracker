import React, { createContext, useContext, useState, useEffect } from 'react';
import { api, setCsrfToken } from '../api/client';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState(false);

  useEffect(() => {
    async function loadUser() {
      try {
        const profile = await api.getMe();
        setUser(profile);
      } catch (err) {
        if (err.status !== 401) {
          console.error('Failed to load current user:', err);
          setSessionError(true);
        }
        setCsrfToken(null);
        setUser(null);
      } finally {
        setLoading(false);
      }
    }
    loadUser();
  }, []);

  const login = async (email, password) => {
    await api.login(email, password);
    const profile = await api.getMe();
    setUser(profile);
    return profile;
  };

  const register = async (payload) => {
    await api.register(payload);
    const profile = await api.getMe();
    setUser(profile);
    return profile;
  };

  const updateProfile = async (payload) => {
    const updated = await api.updateProfile(payload);
    setUser(updated);
    return updated;
  };

  const logout = async () => {
    try {
      await api.logout();
    } catch (err) {
      if (err.status !== 401) throw err;
    }
    setCsrfToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, sessionError, login, register, logout, updateProfile }}>
      {children}
    </AuthContext.Provider>
  );

}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
