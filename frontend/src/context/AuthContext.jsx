import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api } from '../services/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [entitlements, setEntitlements] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshAuth = useCallback(async () => {
    const token = localStorage.getItem('bw_token');
    if (!token) {
      setUser(null);
      setProfile(null);
      setEntitlements(null);
      setLoading(false);
      return;
    }
    try {
      const res = await api.get('/auth/me');
      setUser(res.data.data.user);
      setProfile(res.data.data.profile);
      setEntitlements(res.data.data.entitlements);
    } catch {
      localStorage.removeItem('bw_token');
      setUser(null);
      setProfile(null);
      setEntitlements(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  const login = async (credentials) => {
    const res = await api.post('/auth/login', credentials);
    const { token, user: loggedUser, entitlements: ents } = res.data.data;
    localStorage.setItem('bw_token', token);
    setUser(loggedUser);
    setEntitlements(ents);
    return loggedUser;
  };

  const register = async (payload) => {
    const res = await api.post('/auth/register', payload);
    const { token, user: createdUser, entitlements: ents } = res.data.data;
    localStorage.setItem('bw_token', token);
    setUser(createdUser);
    setEntitlements(ents);
    return res.data.data;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Ignore logout network failures
    }
    localStorage.removeItem('bw_token');
    setUser(null);
    setProfile(null);
    setEntitlements(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        entitlements,
        loading,
        login,
        register,
        logout,
        refreshAuth,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
