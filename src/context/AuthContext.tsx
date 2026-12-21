import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { AppNotification, AuthUser, StudentProfile } from '@shared/types';
import { apiRequest, getStoredToken, setStoredToken } from '@/lib/api';

export type DemoAccountKey =
  | 'student'
  | 'student2'
  | 'student3'
  | 'restaurant'
  | 'restaurant2'
  | 'tiffin'
  | 'operations';

interface AuthContextValue {
  user: AuthUser | null;
  studentProfile: StudentProfile | null;
  notifications: AppNotification[];
  loading: boolean;
  login: (email: string, password: string) => Promise<AuthUser>;
  demoLogin: (accountKey: DemoAccountKey) => Promise<AuthUser>;
  register: (payload: {
    fullName: string;
    email: string;
    password: string;
    phone?: string;
    campusId: string;
    hostelId: string;
    dietaryPreferences?: string[];
  }) => Promise<AuthUser>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const CACHED_AUTH_KEY = 'campusbite_cached_auth';

function readCachedAuth(): { user: AuthUser | null; studentProfile: StudentProfile | null } {
  try {
    const raw = localStorage.getItem(CACHED_AUTH_KEY);
    if (!raw) return { user: null, studentProfile: null };
    return JSON.parse(raw) as { user: AuthUser | null; studentProfile: StudentProfile | null };
  } catch {
    return { user: null, studentProfile: null };
  }
}

function writeCachedAuth(user: AuthUser | null, studentProfile: StudentProfile | null): void {
  try {
    if (user) {
      localStorage.setItem(CACHED_AUTH_KEY, JSON.stringify({ user, studentProfile }));
    } else {
      localStorage.removeItem(CACHED_AUTH_KEY);
    }
  } catch {
    // ignore storage limits
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const hasToken = Boolean(getStoredToken());
  const cached = hasToken ? readCachedAuth() : { user: null, studentProfile: null };
  const [user, setUser] = useState<AuthUser | null>(cached.user);
  const [studentProfile, setStudentProfile] = useState<StudentProfile | null>(cached.studentProfile);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  // Never block first paint when there is no token (or when we already have a cached user)
  const [loading, setLoading] = useState<boolean>(hasToken && !cached.user);

  const refreshMe = useCallback(async () => {
    try {
      const data = await apiRequest<{
        user: AuthUser;
        studentProfile: StudentProfile | null;
        notifications: AppNotification[];
      }>('/api/me');
      setUser(data.user);
      setStudentProfile(data.studentProfile);
      setNotifications(data.notifications);
      writeCachedAuth(data.user, data.studentProfile);
    } catch {
      setUser(null);
      setStudentProfile(null);
      setNotifications([]);
      writeCachedAuth(null, null);
      if (getStoredToken()) {
        setStoredToken(null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (getStoredToken()) {
      void refreshMe();
    } else {
      // Quietly wake free-tier backend while user views the instant /login page
      void apiRequest('/api/health').catch(() => {});
    }
  }, [refreshMe]);

  const login = useCallback(
    async (email: string, password: string) => {
      const data = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setStoredToken(data.token);
      setUser(data.user);
      writeCachedAuth(data.user, null);
      queryClient.clear();
      void refreshMe();
      return data.user;
    },
    [queryClient, refreshMe]
  );

  const demoLogin = useCallback(
    async (accountKey: DemoAccountKey) => {
      const data = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/demo-login', {
        method: 'POST',
        body: JSON.stringify({ accountKey }),
      });
      setStoredToken(data.token);
      setUser(data.user);
      writeCachedAuth(data.user, null);
      queryClient.clear();
      void refreshMe();
      return data.user;
    },
    [queryClient, refreshMe]
  );

  const register = useCallback(
    async (payload: {
      fullName: string;
      email: string;
      password: string;
      phone?: string;
      campusId: string;
      hostelId: string;
      dietaryPreferences?: string[];
    }) => {
      const data = await apiRequest<{ token: string; user: AuthUser }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setStoredToken(data.token);
      setUser(data.user);
      writeCachedAuth(data.user, null);
      queryClient.clear();
      void refreshMe();
      return data.user;
    },
    [queryClient, refreshMe]
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setStoredToken(null);
    writeCachedAuth(null, null);
    setUser(null);
    setStudentProfile(null);
    setNotifications([]);
    queryClient.clear();
  }, [queryClient]);

  return (
    <AuthContext.Provider
      value={{
        user,
        studentProfile,
        notifications,
        loading,
        login,
        demoLogin,
        register,
        logout,
        refreshMe,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
