import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { Admin, customFetch, setAuthTokenGetter, setUnauthorizedHandler } from "@workspace/api-client-react";
import { useLocation } from "wouter";

export interface Access {
  name?: string;
  roleName: string;
  superAdmin: boolean;
  permissions: string[];
}

interface AuthState {
  token: string | null;
  userdata: Admin | null;
  isAuthenticated: boolean;
  access: Access | null;
  /** Whether this person may do something. "super" asks for a super admin. */
  can: (permission: string) => boolean;
  login: (token: string, userdata: Admin, access?: Access) => void;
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

  const [access, setAccess] = useState<Access | null>(() => {
    try {
      return JSON.parse(localStorage.getItem("pointify_access") || "null");
    } catch {
      return null;
    }
  });

  // what the person may do can change while they are signed in: ask again whenever the panel opens
  useEffect(() => {
    if (!token) return;
    customFetch<Access>("/api/auth/me", { method: "GET", responseType: "json" })
      .then((fresh) => {
        localStorage.setItem("pointify_access", JSON.stringify(fresh));
        setAccess(fresh);
      })
      .catch(() => {});
  }, [token]);

  useEffect(() => {
    setAuthTokenGetter(() => localStorage.getItem("pointify_token"));
    // session expired (or rejected by the POS API): sign out and go to the login page
    setUnauthorizedHandler(() => {
      if (!localStorage.getItem("pointify_token")) return;
      localStorage.removeItem("pointify_token");
      localStorage.removeItem("pointify_userdata");
      localStorage.removeItem("pointify_access");
      setToken(null);
      setUserdata(null);
      setAccess(null);
      setLocation("/login");
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  const login = (newToken: string, data: Admin, newAccess?: Access) => {
    localStorage.setItem("pointify_token", newToken);
    localStorage.setItem("pointify_userdata", JSON.stringify(data));
    if (newAccess) localStorage.setItem("pointify_access", JSON.stringify(newAccess));
    else localStorage.removeItem("pointify_access");
    setToken(newToken);
    setUserdata(data);
    setAccess(newAccess ?? null);
  };

  // Until the server has said, nothing but the basics is offered (the server refuses the rest anyway)
  const can = (permission: string) => {
    if (!access) return false;
    if (permission === "super") return access.superAdmin;
    return access.superAdmin || access.permissions.includes(permission);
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
    localStorage.removeItem("pointify_access");
    setToken(null);
    setUserdata(null);
    setAccess(null);
    setLocation("/login");
  };

  return (
    <AuthContext.Provider value={{ token, userdata, isAuthenticated: !!token, access, can, login, updateUserdata, logout }}>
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
