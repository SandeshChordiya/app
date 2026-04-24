import { createContext, useContext, useState, useEffect, useMemo, useCallback } from "react";
import client from "@/api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // On-mount only — intentionally runs once to restore session from cookie.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    client
      .get("/auth/me")
      .then((r) => setUser(r.data))
      .catch(() => setUser(false))
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (email, password) => {
    const { data } = await client.post("/auth/login", { email, password });
    setUser(data);
    return data;
  }, []);

  const logout = useCallback(async () => {
    await client.post("/auth/logout");
    setUser(false);
  }, []);

  // Memoize context value to prevent unnecessary re-renders of consumers.
  const value = useMemo(
    () => ({ user, loading, login, logout, setUser }),
    [user, loading, login, logout]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
