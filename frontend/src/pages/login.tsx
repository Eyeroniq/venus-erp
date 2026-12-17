import { useState, type FormEvent } from "react"
import { Navigate, useLocation, useNavigate } from "react-router-dom"
import { AlertCircle, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Field } from "@/components/common"
import { SlowHint } from "@/components/slow-hint"
import { useAuth } from "@/lib/auth"

export default function LoginPage() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const from = (location.state as { from?: string } | null)?.from ?? "/"

  if (user) return <Navigate to={from} replace />

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await login(username, password)
      navigate(from, { replace: true })
    } catch (err) {
      setError((err as Error).message === "Incorrect username or password" ? "That username and password do not match. Check both and try again." : (err as Error).message)
      document.getElementById("password")?.focus()
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_minmax(0,1.1fr)]">
      <main className="flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-[20rem] space-y-8">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-ink text-base font-semibold text-paper">V</span>
            <span className="text-md font-semibold">Venus ERP</span>
          </div>
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold">Sign in</h1>
            <p className="text-md text-ink-3">Use the account your administrator gave you.</p>
          </div>
          <form onSubmit={submit} className="space-y-4">
            <Field label="Username" htmlFor="username">
              <Input id="username" name="username" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required autoFocus />
            </Field>
            <Field label="Password" htmlFor="password">
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                aria-invalid={!!error}
                aria-describedby={error ? "login-error" : undefined}
              />
            </Field>
            {error && (
              <p id="login-error" role="alert" className="flex items-start gap-2 text-base text-danger">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
              </p>
            )}
            <Button type="submit" className="w-full" disabled={busy}>
              {busy && <Loader2 className="animate-spin" />}
              Sign in
            </Button>
            <SlowHint active={busy} />
          </form>
        </div>
      </main>
      <aside className="hidden border-l border-rule bg-paper-2 lg:flex lg:flex-col lg:justify-between lg:p-12">
        <p className="text-sm text-ink-3">Venus Engineering</p>
        <div className="max-w-md space-y-6">
          <p className="text-3xl font-semibold leading-tight">From purchase order to dispatch, in one place.</p>
          <ul className="space-y-3 text-md text-ink-2">
            <li>Orders and their drawings, with deadlines and progress.</li>
            <li>A weekly schedule for every work center.</li>
            <li>QA inspection on every finished operation.</li>
            <li>Stock issued to tasks and reorder alerts.</li>
          </ul>
        </div>
        <p className="text-sm text-ink-3">Manufacturing ERP</p>
      </aside>
    </div>
  )
}
