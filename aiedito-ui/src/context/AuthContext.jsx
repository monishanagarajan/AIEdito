import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { API_BASE_URL } from "../config/api";

const AuthContext = createContext(null);

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const syncUserState = useCallback((nextUser) => {
    setUser(nextUser || null);
    try {
      // Never store sensitive JWT tokens in localStorage
      localStorage.removeItem("aieditoToken");
      if (nextUser) {
        localStorage.setItem(
          "aieditoCurrentUser",
          JSON.stringify({
            id: nextUser.id,
            fullName: nextUser.fullName || nextUser.name,
            name: nextUser.fullName || nextUser.name,
            email: nextUser.email,
            profileImage: nextUser.profileImage || null,
            emailVerified: Boolean(nextUser.emailVerified),
            authProvider: nextUser.authProvider || "email"
          })
        );
      } else {
        localStorage.removeItem("aieditoCurrentUser");
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const refreshSession = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/auth/me`, {
        method: "GET",
        credentials: "include"
      });
      if (!res.ok) {
        syncUserState(null);
        return null;
      }
      const data = await res.json();
      if (data?.success && data.user) {
        syncUserState(data.user);
        return data.user;
      }
      syncUserState(null);
      return null;
    } catch {
      syncUserState(null);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [syncUserState]);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const logout = useCallback(async () => {
    try {
      await fetch(`${API_BASE_URL}/api/auth/logout`, {
        method: "POST",
        credentials: "include"
      });
    } catch {
      // ignore network failure during logout cleanup
    }
    try {
      sessionStorage.removeItem("aieditoVictoryPlayed");
      sessionStorage.removeItem("aieditoVictoryTrigger");
    } catch {
      // ignore storage errors
    }
    syncUserState(null);
  }, [syncUserState]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user?.id),
        isLoading,
        refreshSession,
        setVerifiedUser: syncUserState,
        logout
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
