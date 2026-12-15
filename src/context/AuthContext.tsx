import React, { createContext, useCallback, useContext, useState } from 'react';
import { AuthUser, UserRole } from '../types';

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    fullName: string;
    email: string;
    password: string;
    role: UserRole;
    departmentCode: string;
  }) => Promise<void>;
  logout: () => void;
  apiFetch: <T = unknown>(url: string, options?: RequestInit) => Promise<T>;
  downloadFile: (url: string, fallbackFilename: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

interface AuthResponse {
  token: string;
  user: AuthUser;
  error?: string;
}

async function submitAuthRequest(url: string, payload: unknown, fallbackError: string): Promise<AuthResponse> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(`Authentication server unavailable (${res.status}). Ensure the EduPulse AI backend is running.`);
  }
  const data = (await res.json()) as AuthResponse;
  if (!res.ok) {
    throw new Error(data.error || fallbackError);
  }
  return data;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  // Token kept strictly in React memory for session security
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);

  const login = useCallback(async (email: string, password: string) => {
    const data = await submitAuthRequest('/api/auth/login', { email, password }, 'Sign in failed.');
    setToken(data.token);
    setUser(data.user);
  }, []);

  const register = useCallback(
    async (payload: {
      fullName: string;
      email: string;
      password: string;
      role: UserRole;
      departmentCode: string;
    }) => {
      const data = await submitAuthRequest('/api/auth/register', payload, 'Registration failed.');
      setToken(data.token);
      setUser(data.user);
    },
    []
  );

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  const apiFetch = useCallback(
    async <T = unknown>(url: string, options: RequestInit = {}): Promise<T> => {
      const headers = new Headers(options.headers);
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }

      const res = await fetch(url, { ...options, headers });
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.error || `Request failed (${res.status})`);
        }
        return json as T;
      }

      if (!res.ok) {
        throw new Error(`Request failed (${res.status})`);
      }
      return (await res.text()) as unknown as T;
    },
    [token]
  );

  const downloadFile = useCallback(
    async (url: string, fallbackFilename: string) => {
      const headers = new Headers();
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      const res = await fetch(url, { headers });
      if (!res.ok) {
        let errMsg = `Download failed (${res.status})`;
        try {
          const j = await res.json();
          if (j.error) errMsg = j.error;
        } catch {
          // ignore
        }
        throw new Error(errMsg);
      }

      const blob = await res.blob();
      const disposition = res.headers.get('Content-Disposition');
      let filename = fallbackFilename;
      const match = disposition?.match(/filename="([^"]+)"/);
      if (match?.[1]) filename = match[1];

      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objectUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objectUrl);
    },
    [token]
  );

  return (
    <AuthContext.Provider value={{ user, token, login, register, logout, apiFetch, downloadFile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
