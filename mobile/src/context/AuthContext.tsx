import { createContext, useCallback, useContext, useEffect, useMemo, useState, type PropsWithChildren } from 'react';
import { api, setAccessToken } from '../services/api';
import { tokenStorage } from '../services/tokenStorage';

type AuthContextValue = {
  token: string | null;
  loading: boolean;
  storageError: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: PropsWithChildren) {
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [storageError, setStorageError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    tokenStorage.get()
      .then((savedToken) => {
        if (!active) return;
        setAccessToken(savedToken);
        setToken(savedToken);
      })
      .catch(() => {
        if (active) setStorageError('Sesi lokal tidak dapat dibaca. Silakan masuk kembali.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const result = await api.login({ email, password });
    await tokenStorage.set(result.accessToken);
    setAccessToken(result.accessToken);
    setToken(result.accessToken);
    setStorageError(null);
  }, []);

  const signOut = useCallback(async () => {
    try {
      await tokenStorage.clear();
      setStorageError(null);
    } catch {
      setStorageError('Penyimpanan sesi tidak dapat dibersihkan di perangkat ini.');
    } finally {
      setAccessToken(null);
      setToken(null);
    }
  }, []);

  const value = useMemo(() => ({ token, loading, storageError, signIn, signOut }), [token, loading, storageError, signIn, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth harus digunakan di dalam AuthProvider');
  return value;
}
