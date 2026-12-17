import { useEffect, useState } from "react"
import { useTheme } from "next-themes"

/** SVG attributes cannot read CSS variables, so resolve the tokens to colour strings for Recharts. */
export function useChartColors() {
  const { resolvedTheme } = useTheme()
  const read = () => {
    const s = getComputedStyle(document.documentElement)
    const v = (name: string) => `oklch(${s.getPropertyValue(`--${name}`).trim()})`
    return { signal: v("signal"), ink: v("ink-2"), muted: v("muted-ink"), rule: v("rule"), paper3: v("paper-3"), danger: v("danger") }
  }
  const [colors, setColors] = useState(read)
  useEffect(() => {
    // wait a frame so the theme class has been applied
    const id = requestAnimationFrame(() => setColors(read()))
    return () => cancelAnimationFrame(id)
  }, [resolvedTheme])
  return colors
}

export const tooltipProps = {
  contentStyle: {
    background: "oklch(var(--popover))",
    border: "none",
    borderRadius: 8,
    boxShadow: "var(--shadow-overlay)",
    color: "oklch(var(--popover-foreground))",
    fontSize: 13,
    padding: "8px 10px",
  },
  labelStyle: { color: "oklch(var(--popover-foreground))", fontWeight: 600, marginBottom: 4 },
  itemStyle: { padding: 0 },
}
