import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { Admin, setAuthTokenGetter, setUnauthorizedHandler } from "@workspace/api-client-react";
import { useLocation } from "wouter";

interface AuthState {
  token: string | null;
  userdata: Admin | null;
  isAuthenticated: boolean;
  login: (token: string, userdata: Admin) => void;
  updateUserdata: (patch: Partial<Admin>) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

// Registered when the module loads, NOT in an effect: a page's first request is made before the provider's effects
// run, and would otherwise go out without the token (401, then silent retries).
setAuthTokenGetter(() => localStorage.getItem("pointify_token"));

export function AuthProvider({ children }: { children: ReactNode }) {
  const [, setLocation] = useLocation();
  const [token, setToken] = useState<string | null>(() => localStorage.getItem("pointify_token"));
  const [userdata, setUserdata] = useState<Admin | null>(() => {
    const saved = localStorage.getItem("pointify_userdata");
    return saved ? JSON.parse(saved) : null;
  });

  useEffect(() => {
    setAuthTokenGetter(() => localStorage.getItem("pointify_token"));
    // session expired (or rejected by the POS API): sign out and go to the login page
    setUnauthorizedHandler(() => {
      if (!localStorage.getItem("pointify_token")) return;
      localStorage.removeItem("pointify_token");
      localStorage.removeItem("pointify_userdata");
      setToken(null);
      setUserdata(null);
      setLocation("/login");
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  const login = (newToken: string, data: Admin) => {
    localStorage.setItem("pointify_token", newToken);
    localStorage.setItem("pointify_userdata", JSON.stringify(data));
    setToken(newToken);
    setUserdata(data);
  };

  const updateUserdata = (patch: Partial<Admin>) => {
    setUserdata((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...patch };
      localStorage.setItem("pointify_userdata", JSON.stringify(next));
      return next;
    });
  };

  const logout = () => {
    localStorage.removeItem("pointify_token");
    localStorage.removeItem("pointify_userdata");
    setToken(null);
    setUserdata(null);
    setLocation("/login");
  };

  return (
    <AuthContext.Provider value={{ token, userdata, isAuthenticated: !!token, login, updateUserdata, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
