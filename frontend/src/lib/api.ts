const API_BASE = import.meta.env.VITE_API_URL ?? ""
const TOKEN_KEY = "erp_token"

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
}

let onUnauthorized: () => void = () => {}
export function setUnauthorizedHandler(fn: () => void) {
  onUnauthorized = fn
}

function errorMessage(body: unknown, fallback: string): string {
  const detail = (body as { detail?: unknown })?.detail
  if (typeof detail === "string") return detail
  if (Array.isArray(detail) && detail.length) {
    // FastAPI validation errors
    return detail
      .map((d: { loc?: (string | number)[]; msg?: string }) => `${d.loc?.slice(1).join(".") ?? ""}: ${d.msg ?? ""}`)
      .join("; ")
  }
  return fallback
}

async function request<T>(method: string, path: string, body?: unknown, form?: URLSearchParams | FormData): Promise<T> {
  const headers: Record<string, string> = {}
  const token = tokenStore.get()
  if (token) headers.Authorization = `Bearer ${token}`
  if (body !== undefined) headers["Content-Type"] = "application/json"

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
  })
  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    if (res.status === 401 && path !== "/api/auth/login") onUnauthorized()
    throw new ApiError(res.status, errorMessage(data, `${res.status} ${res.statusText}`))
  }
  return data as T
}

export const api = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T>(path: string, body?: unknown) => request<T>("POST", path, body ?? {}),
  /** multipart upload of one file under the field name `file` */
  upload: <T>(path: string, file: File, method: "POST" | "PUT" = "POST") => {
    const fd = new FormData()
    fd.append("file", file)
    return request<T>(method, path, undefined, fd)
  },
  /** authenticated binary download (e.g. a drawing PDF) */
  blob: async (path: string): Promise<Blob> => {
    const token = tokenStore.get()
    const res = await fetch(`${API_BASE}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
    if (!res.ok) throw new ApiError(res.status, res.status === 404 ? "No drawing attached" : `${res.status} ${res.statusText}`)
    return res.blob()
  },
  patch: <T>(path: string, body: unknown) => request<T>("PATCH", path, body),
  del: (path: string) => request<void>("DELETE", path),
  login: (username: string, password: string) =>
    request<{ access_token: string }>("POST", "/api/auth/login", undefined, new URLSearchParams({ username, password })),
}

export function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") p.set(k, String(v))
  const s = p.toString()
  return s ? `?${s}` : ""
}
