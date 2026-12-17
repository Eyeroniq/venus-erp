import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { api, setUnauthorizedHandler, tokenStore } from "./api"
import type { User } from "./types"

interface AuthState {
  user: User | null
  isLoading: boolean
  isAdmin: boolean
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
    queryFn: () => api.get<User>("/api/auth/me"),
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
      isAdmin: me.data?.group_name === "Admin",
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
