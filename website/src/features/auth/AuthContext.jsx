import { createContext, useContext, useEffect, useState } from 'react';
import { subscribeUnauthorized } from '../../services/api';
import { authApi } from './auth.api';

const AuthContext = createContext({
  user: null,
  loading: true,
  isAuthenticated: false,
  login: async () => ({}),
  signup: async () => ({}),
  logout: async () => {},
  updateUser: () => {},
});

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Purge legacy localStorage JWT from older versions so tokens only live in HttpOnly cookies
    try {
      localStorage.removeItem('token');
    } catch {
      // storage restricted
    }

    let active = true;
    authApi
      .getMe()
      .then((res) => {
        if (!active) return;
        if (res.ok && res.data?.user) {
          setUser(res.data.user);
        } else {
          setUser(null);
        }
      })
      .catch(() => {
        if (active) setUser(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const unsub = subscribeUnauthorized(() => {
      setUser(null);
    });

    return () => {
      active = false;
      unsub();
    };
  }, []);

  const login = async (email, password) => {
    const res = await authApi.login(email, password);
    if (!res.ok) return { error: res.error || 'Invalid email or password.' };
    setUser(res.data.user);
    return { success: true };
  };

  const signup = async (name, email, password) => {
    const res = await authApi.signup(name, email, password);
    if (!res.ok) return { error: res.error || 'Unable to create account.' };
    setUser(res.data.user);
    return { success: true };
  };

  const updateUser = (fields) => {
    setUser((prev) => (prev ? { ...prev, ...fields } : fields));
  };

  const logout = async () => {
    await authApi.logout().catch(() => {});
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        login,
        signup,
        updateUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
