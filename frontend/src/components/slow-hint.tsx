import { useEffect, useState } from "react"

/** After a few seconds of waiting, explains the free-plan cold start instead of leaving a silent spinner. */
export function SlowHint({ active, className }: { active: boolean; className?: string }) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (!active) return setSlow(false)
    const id = setTimeout(() => setSlow(true), 4000)
    return () => clearTimeout(id)
  }, [active])
  if (!slow) return null
  return (
    <p role="status" className={className ?? "text-sm text-ink-3"}>
      The server is waking up after a quiet spell. On the free plan this can take up to a minute.
    </p>
  )
}
