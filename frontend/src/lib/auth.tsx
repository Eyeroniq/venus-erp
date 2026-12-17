import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { api, setUnauthorizedHandler, tokenStore } from "./api"
import type { Me, Permission } from "./types"

interface AuthState {
  user: Me | null
  isLoading: boolean
  isAdmin: boolean
  /** true when the signed-in user's group holds this permission */
  can: (permission: Permission) => boolean
  login: (username: string, password: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthState | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const [token, setToken] = useState(() => tokenStore.get())

  const logout = useCallback(() => {
    tokenStore.clear()
    setToken(null)
    qc.clear()
  }, [qc])

  useEffect(() => setUnauthorizedHandler(logout), [logout])

  const me = useQuery({
    queryKey: ["me", token],
    queryFn: () => api.get<Me>("/api/auth/me"),
    enabled: !!token,
    retry: false,
    staleTime: 5 * 60_000,
  })

  const login = useCallback(async (username: string, password: string) => {
    const { access_token } = await api.login(username, password)
    tokenStore.set(access_token)
    setToken(access_token)
  }, [])

  const value = useMemo<AuthState>(
    () => ({
      user: token ? (me.data ?? null) : null,
      isLoading: !!token && me.isLoading,
      // an older API without a permissions list means no extra rights
      isAdmin: !!me.data?.permissions?.includes("users.manage"),
      can: (p: Permission) => !!me.data?.permissions?.includes(p),
      login,
      logout,
    }),
    [token, me.data, me.isLoading, login, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error("useAuth must be used within AuthProvider")
  return ctx
}
