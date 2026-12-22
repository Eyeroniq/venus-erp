import { useMemo, useState } from "react"
import { Link, useSearchParams } from "react-router-dom"
import { ChevronDown, ChevronRight, ClipboardCheck, Plus, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Empty, ErrorState, Loading, Nil, Page, PageHeader, Pill, ProgressBar, type Tone } from "@/components/common"
import { useAuth } from "@/lib/auth"
import { fmtDate, fmtNumber } from "@/lib/format"
import { useDrawings, useJobCards, usePurchaseOrders } from "@/lib/queries"
import type { Drawing, JobCardSummary } from "@/lib/types"
import { cn } from "@/lib/utils"
import { JobCardRouteDialog } from "./job-card-route-dialog"

export const jobCardTone = (s: JobCardSummary["status"]): Tone => (s === "Completed" ? "success" : s === "In progress" ? "info" : "neutral")

const pct = (done: number, total: number) => (total ? Math.round((done * 100) / total) : 0)

interface OrderGroup {
  po_id: string
  customer: string
  customerPo: string | null
  lines: Drawing[]
  done: number
  needed: number
  cards: number
  /** average completion of every part on the order (parts without a card count as 0) */
  percent: number
}

function PartRow({ d, card, onRoute }: { d: Drawing; card?: JobCardSummary; onRoute: (d: Drawing) => void }) {
  const { can } = useAuth()
  const name = d.part_number || d.drawing_name
  const p = pct(d.job_card_done, d.job_card_required)
  const finished = d.stage === 8 || (card?.status === "Completed")
  return (
    <li className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1.3fr)_auto] items-center gap-4 border-t border-rule px-4 py-3 first:border-t-0 max-md:grid-cols-1">
      <div className="min-w-0">
        {d.job_card_id ? (
          <Link to={`/job-cards/${d.job_card_id}`} className="font-semibold tnum hover:underline">
            {name}
          </Link>
        ) : (
          <span className="font-semibold tnum">{name}</span>
        )}
        <div className="truncate text-sm text-ink-3">
          {d.part_number ? d.drawing_name : d.drawing_id} · {fmtNumber(d.quantity)} {d.unit}
        </div>
      </div>
      <div className="min-w-0">
        {d.job_card_id ? (
          <div className="flex items-center gap-2.5">
            <ProgressBar value={finished ? 100 : p} tone={finished ? "success" : "ink"} className="w-24" />
            <span className="whitespace-nowrap text-sm tnum">
              <span className="font-medium">{finished ? 100 : p}%</span> <span className="text-ink-3">· {d.job_card_done}/{d.job_card_required} processes</span>
            </span>
          </div>
        ) : (
          <Nil>No job card yet</Nil>
        )}
      </div>
      <div className="min-w-0 text-sm">
        {finished ? (
          <Pill tone="success">Done</Pill>
        ) : d.current_step ? (
          <span className="block truncate">
            <span className="text-ink-3">Now at </span>
            <span className="font-medium">
              {d.current_step.sequence_no ?? d.current_step.sr_no}. {d.current_step.process_name}
            </span>{" "}
            <span className="text-ink-3">({d.current_step.machine_name})</span>
          </span>
        ) : d.stage === 7 ? (
          <Pill tone="signal">Quality check</Pill>
        ) : (
          <Nil>{d.job_card_id ? "No sequence set" : "Not started"}</Nil>
        )}
      </div>
      <div className="flex justify-end">
        {d.job_card_id ? (
          <div className="flex gap-1">
            {can("jobcards.manage") && (
              <>
                <Button size="sm" variant="ghost" onClick={() => onRoute(d)}>
                  Sequence
                </Button>
                <Button size="sm" variant="ghost" asChild>
                  <Link to={`/job-cards/${d.job_card_id}/edit`}>Edit</Link>
                </Button>
              </>
            )}
            <Button size="sm" variant="outline" asChild>
              <Link to={`/job-cards/${d.job_card_id}`}>Open</Link>
            </Button>
          </div>
        ) : (
          can("jobcards.manage") && (
            <Button size="sm" variant="outline" onClick={() => onRoute(d)}>
              <ClipboardCheck /> Job card
            </Button>
          )
        )}
      </div>
    </li>
  )
}

export default function JobCardsPage() {
  const { can } = useAuth()
  const [params, setParams] = useSearchParams()
  const lines = useDrawings()
  const cards = useJobCards()
  const { data: orders = [] } = usePurchaseOrders(undefined, can("orders.view"))
  const [query, setQuery] = useState("")
  const [routeLine, setRouteLine] = useState<Drawing | null>(null)
  const open = new Set((params.get("po") ?? "").split(",").filter(Boolean))
  const toggle = (po: string) => {
    const next = new Set(open)
    if (next.has(po)) next.delete(po)
    else next.add(po)
    setParams(next.size ? { po: [...next].join(",") } : {}, { replace: true })
  }

  const cardById = useMemo(() => new Map((cards.data ?? []).map((c) => [c.job_card_id, c])), [cards.data])

  const groups: OrderGroup[] = useMemo(() => {
    const m = new Map<string, OrderGroup>()
    for (const d of lines.data ?? []) {
      const card = d.job_card_id ? cardById.get(d.job_card_id) : undefined
      const order = orders.find((o) => o.po_id === d.po_id)
      const g = m.get(d.po_id) ?? {
        po_id: d.po_id,
        customer: d.company_name,
        customerPo: order?.customer_po_number ?? card?.po_number ?? null,
        lines: [],
        done: 0,
        needed: 0,
        cards: 0,
        percent: 0,
      }
      g.customerPo ||= order?.customer_po_number ?? card?.po_number ?? null
      g.lines.push(d)
      if (d.job_card_id) {
        g.cards += 1
        g.needed += d.job_card_required
        g.done += d.stage === 8 ? d.job_card_required : d.job_card_done
      }
      m.set(d.po_id, g)
    }
    for (const g of m.values()) {
      const parts = g.lines.map((l) => (l.stage === 8 ? 100 : l.job_card_id ? pct(l.job_card_done, l.job_card_required) : 0))
      g.percent = parts.length ? Math.round(parts.reduce((a, b) => a + b, 0) / parts.length) : 0
    }
    const q = query.trim().toLowerCase()
    return [...m.values()]
      .filter((g) => !q || `${g.po_id} ${g.customerPo ?? ""} ${g.customer} ${g.lines.map((l) => `${l.part_number ?? ""} ${l.drawing_name}`).join(" ")}`.toLowerCase().includes(q))
      .sort((a, b) => b.po_id.localeCompare(a.po_id, undefined, { numeric: true }))
  }, [lines.data, cardById, orders, query])

  // cards made by hand without an order line
  const loose = (cards.data ?? []).filter((c) => !(lines.data ?? []).some((d) => d.job_card_id === c.job_card_id))

  return (
    <Page>
      <PageHeader
        title="Job cards"
        description="Grouped by purchase order. Open an order to see its parts; open a part to see its job card and how much is complete."
        actions={
          can("jobcards.manage") && (
            <Button variant="outline" asChild>
              <Link to="/job-cards/new">
                <Plus /> Job card without an order
              </Link>
            </Button>
          )
        }
      />
      <div className="relative w-full max-w-[22rem]">
        <Search aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" />
        <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter by order, customer PO or drawing no." aria-label="Filter job cards" className="h-8 pl-8" />
      </div>

      {lines.error ? (
        <ErrorState error={lines.error} onRetry={() => lines.refetch()} />
      ) : lines.isLoading || cards.isLoading ? (
        <Loading rows={6} />
      ) : groups.length === 0 ? (
        <Empty title={query ? `Nothing matches “${query}”` : "No purchase orders yet"} description="Job cards are made for the parts on purchase orders." />
      ) : (
        <ul className="space-y-3">
          {groups.map((g) => {
            const isOpen = open.has(g.po_id)
            const p = g.percent
            return (
              <li key={g.po_id} className="overflow-hidden rounded-lg border border-rule">
                <button
                  type="button"
                  onClick={() => toggle(g.po_id)}
                  aria-expanded={isOpen}
                  className={cn("flex w-full flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 text-left transition-colors duration-micro hover:bg-paper-2", isOpen && "bg-paper-2")}
                >
                  {isOpen ? <ChevronDown className="h-4 w-4 shrink-0 text-ink-3" /> : <ChevronRight className="h-4 w-4 shrink-0 text-ink-3" />}
                  <span className="min-w-0 flex-1">
                    <span className="block text-md font-semibold tnum">
                      {g.po_id}
                      {g.customerPo && <span className="font-normal text-ink-3"> · PO {g.customerPo}</span>}
                    </span>
                    <span className="block truncate text-sm text-ink-3">{g.customer}</span>
                  </span>
                  <span className="text-sm text-ink-3 tnum">
                    {g.lines.length} {g.lines.length === 1 ? "part" : "parts"} · {g.cards} job {g.cards === 1 ? "card" : "cards"}
                  </span>
                  <span className="flex items-center gap-2.5">
                    <ProgressBar value={p} tone={p === 100 ? "success" : "ink"} className="w-28" />
                    <span className="w-10 text-right text-sm font-medium tnum">{p}%</span>
                  </span>
                </button>
                {isOpen && (
                  <ul className="border-t border-rule">
                    {g.lines.map((d) => (
                      <PartRow key={d.drawing_id} d={d} card={d.job_card_id ? cardById.get(d.job_card_id) : undefined} onRoute={setRouteLine} />
                    ))}
                  </ul>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {loose.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-md font-semibold">Job cards without an order</h2>
          <ul className="divide-y divide-rule rounded-lg border border-rule">
            {loose.map((c) => (
              <li key={c.job_card_id} className="flex items-center gap-4 px-4 py-3">
                <Link to={`/job-cards/${c.job_card_id}`} className="font-semibold tnum hover:underline">
                  {c.drawing_number}
                </Link>
                <span className="min-w-0 flex-1 truncate text-sm text-ink-3">
                  {c.part_name ?? c.job_card_id}
                  {c.customer_name && ` · ${c.customer_name}`}
                  {c.start_date && ` · started ${fmtDate(c.start_date)}`}
                </span>
                <span className="text-sm tnum">
                  {pct(c.operations_done, c.operation_count)}% <span className="text-ink-3">· {c.operations_done}/{c.operation_count}</span>
                </span>
                <Pill tone={jobCardTone(c.status)}>{c.status}</Pill>
              </li>
            ))}
          </ul>
        </section>
      )}

      <JobCardRouteDialog
        line={routeLine}
        customerPo={routeLine ? (orders.find((o) => o.po_id === routeLine.po_id)?.customer_po_number ?? null) : null}
        open={!!routeLine}
        onOpenChange={(o) => !o && setRouteLine(null)}
      />
    </Page>
  )
}
