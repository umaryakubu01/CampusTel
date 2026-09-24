import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import * as authService from '../services/authService';
import { clearToken, getToken, saveToken, SESSION_EXPIRED, TOKEN_KEY } from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [admin, setAdmin] = useState(null);
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState('');
  const generation = useRef(0);

  const logout = useCallback(() => {
    generation.current++;
    clearToken();
    setAdmin(null);
    setSessionError('');
    setLoading(false);
  }, []);

  const restoreSession = useCallback(async () => {
    const current = ++generation.current;
    setSessionError('');
    if (!getToken()) {
      setAdmin(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const result = await authService.getCurrentAdmin();
      if (generation.current === current) setAdmin(result.admin);
    } catch (error) {
      if (generation.current === current) {
        setAdmin(null);
        if (![401, 403].includes(error.status)) setSessionError(error.message);
      }
    } finally {
      if (generation.current === current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    restoreSession();
    const syncStorage = (event) => {
      if (event.key === TOKEN_KEY || event.key === null) restoreSession();
    };
    // A document restored from the browser's back/forward cache must recheck
    // the session rather than display an old authenticated React state.
    const onPageShow = event => { if (event.persisted) restoreSession(); };
    window.addEventListener('pageshow', onPageShow);
    window.addEventListener(SESSION_EXPIRED, logout);
    window.addEventListener('storage', syncStorage);
    return () => {
      generation.current++;
      window.removeEventListener('pageshow', onPageShow);
      window.removeEventListener(SESSION_EXPIRED, logout);
      window.removeEventListener('storage', syncStorage);
    };
  }, [logout, restoreSession]);

  const login = async (email, password) => {
    const current = ++generation.current;
    const result = await authService.login(email, password);
    if (generation.current !== current) return;
    saveToken(result.token);
    setAdmin(result.admin);
    setSessionError('');
  };

  return <AuthContext.Provider value={{
    admin, authenticated: Boolean(admin), loading, sessionError, restoreSession, login, logout,
  }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
