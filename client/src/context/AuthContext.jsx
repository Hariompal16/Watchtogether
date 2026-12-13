import { createContext, useContext, useEffect, useState } from "react";
import api from "../services/api";
const Auth = createContext();
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null),
    [loading, setLoading] = useState(true);
  useEffect(() => {
    api
      .get("/auth/me")
      .then((r) => setUser(r.data.user))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);
  const login = async (path, data) => {
    const r = await api.post(path, data);
    setUser(r.data.user);
    return r.data.user;
  };
  const logout = async () => {
    await api.post("/auth/logout");
    setUser(null);
  };
  return (
    <Auth.Provider value={{ user, loading, login, logout, setUser }}>
      {children}
    </Auth.Provider>
  );
}
export const useAuth = () => useContext(Auth);
