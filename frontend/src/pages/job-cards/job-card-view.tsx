import { Link, useNavigate, useParams } from "react-router-dom"
import { Check, Download, ExternalLink, MoreHorizontal, Pencil, Printer, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Skeleton } from "@/components/ui/skeleton"
import { Empty, ErrorState, Facts, Nil, Page, PageHeader, Pill, ProgressBar, Section } from "@/components/common"
import { useConfirm } from "@/components/confirm-dialog"
import { useAuth } from "@/lib/auth"
import { fmtDate, fmtDateTime, fmtNumber } from "@/lib/format"
import { useDeleteJobCard, useJobCard, useJobCardDrawing, useJobCardProgress } from "@/lib/queries"
import { cn } from "@/lib/utils"
import { JobCardSheets } from "./job-card-sheet"
import { jobCardTone } from "./job-cards-page"

function DrawingViewer({ id, updatedAt, name }: { id: string; updatedAt: string; name: string | null }) {
  const d = useJobCardDrawing(id, updatedAt, true)
  if (d.isLoading) return <Skeleton className="h-[560px] w-full" />
  if (d.error || !d.data) return <ErrorState error={d.error as Error} onRetry={() => d.refetch()} />
  const isPdf = d.data.type === "application/pdf"
  return (
    <div className="space-y-2">
      <div className="overflow-hidden rounded-lg border border-rule bg-paper-2">
        {isPdf ? (
          <iframe title={`Drawing ${name ?? ""}`} src={`${d.data.url}#pagemode=none&view=FitH`} className="h-[620px] w-full" />
        ) : (
          <img src={d.data.url} alt={`Drawing ${name ?? ""}`} className="max-h-[620px] w-full object-contain" />
        )}
      </div>
      <div className="flex gap-2">
        <Button size="sm" variant="outline" asChild>
          <a href={d.data.url} target="_blank" rel="noreferrer">
            <ExternalLink /> Open full size
          </a>
        </Button>
        <Button size="sm" variant="ghost" asChild>
          <a href={d.data.url} download={name ?? "drawing"}>
            <Download /> Download
          </a>
        </Button>
      </div>
    </div>
  )
}

export default function JobCardViewPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { can } = useAuth()
  const confirm = useConfirm()
  const del = useDeleteJobCard()
  const { data: jc, isLoading, error, refetch } = useJobCard(id)
  const progress = useJobCardProgress()
  // the same people the API lets sign off the card
  const canSignOff = can("jobcards.manage") || can("drawings.write") || can("tasks.inspect")

  if (isLoading)
    return (
      <Page>
        <Skeleton className="h-8 w-72" />
        <Skeleton className="h-24" />
        <Skeleton className="h-96" />
      </Page>
    )
  if (error || !jc)
    return (
      <Page>
        <ErrorState error={error} onRetry={() => refetch()} />
        <Button variant="outline" asChild>
          <Link to="/job-cards">Back to job cards</Link>
        </Button>
      </Page>
    )


  const route = jc.operations
    .filter((o) => o.required)
    .sort((a, b) => (a.sequence_no ?? 10000) - (b.sequence_no ?? 10000) || (a.sr_no ?? 0) - (b.sr_no ?? 0))
  const current = route.find((o) => !o.done)
  const complete = route.length ? Math.round((route.filter((o) => o.done).length * 100) / route.length) : 0

  return (
    <Page>
      <PageHeader
        title={<span className="tnum">{jc.drawing_number}</span>}
        status={<Pill tone={jobCardTone(jc.status)}>{jc.status}</Pill>}
        description={`${jc.part_name ?? "Job card"}${jc.revision ? `, rev. ${jc.revision}` : ""}. ${jc.job_card_id} · format ${jc.format_no}${jc.created_by_name ? ` · created by ${jc.created_by_name}` : ""} · updated ${fmtDateTime(jc.updated_at)}.`}
        actions={
          <>
            <Button variant="outline" onClick={() => window.print()}>
              <Printer /> Print
            </Button>
            {can("jobcards.manage") && (
              <>
                <Button asChild>
                  <Link to={`/job-cards/${jc.job_card_id}/edit`}>
                    <Pencil /> Edit
                  </Link>
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="icon" aria-label="More job card actions">
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuItem
                      className="text-danger focus:text-danger"
                      onClick={async () => {
                        if (await confirm({ title: `Delete job card ${jc.drawing_number}?`, description: "Its process rows and drawing are deleted too. This cannot be undone.", confirmLabel: "Delete job card", destructive: true }))
                          del.mutate(jc.job_card_id, { onSuccess: () => navigate("/job-cards") })
                      }}
                    >
                      <Trash2 /> Delete job card
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </>
            )}
          </>
        }
      />

      <Facts
        items={[
          { label: "Customer", value: jc.customer_name ?? <Nil>Not set</Nil>, hint: jc.po_number ? `P.O. ${jc.po_number}` : undefined },
          { label: "Quantity / batch", value: fmtNumber(jc.quantity), hint: jc.estimated_time ? `Estimated ${jc.estimated_time}` : undefined },
          { label: "Start date", value: fmtDate(jc.start_date), hint: jc.completion_date ? `Completed ${fmtDate(jc.completion_date)}` : "Not completed" },
          {
            label: "Completed",
            value: `${complete}%`,
            hint: `${jc.operations_done} of ${jc.operation_count} processes done`,
          },
        ]}
      />

      {jc.po_id && can("orders.view") && (
        <p className="text-base text-ink-3">
          From purchase order{" "}
          <Link to={`/purchase/${jc.po_id}`} className="text-foreground underline underline-offset-2">
            {jc.po_id}
          </Link>
          .
        </p>
      )}

      <Section title="Process sequence" description="The order this job goes through its processes. Each one is filled in on the Process tab with Complete step.">
        {route.length === 0 ? (
          <Empty compact title="No sequence set" description="Open Job card on the order line and click the processes in order." />
        ) : (
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <ProgressBar value={complete} tone={complete === 100 ? "success" : "ink"} className="w-full max-w-md" />
              <span className="text-md font-semibold tnum">{complete}% complete</span>
            </div>
            <ol className="flex flex-wrap gap-2">
              {route.map((o) => {
                const isNow = current?.operation_id === o.operation_id
                return (
                  <li
                    key={o.operation_id}
                    className={cn(
                      "flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-sm",
                      o.done ? "border-success/40 bg-success-soft text-success" : isNow ? "border-foreground font-medium" : "border-rule text-ink-3",
                    )}
                  >
                    <span className="tnum">{o.sequence_no ?? o.sr_no}</span>
                    {o.done && <Check className="h-3.5 w-3.5" />}
                    <span>
                      {o.process_name} <span className="opacity-70">({o.machine_name})</span>
                    </span>
                    {isNow && <span className="rounded bg-foreground px-1.5 text-xs text-paper">now</span>}
                  </li>
                )
              })}
            </ol>
          </div>
        )}
      </Section>

      <Section
        title="Job card"
        description={`${jc.operations_done} of ${jc.operation_count} needed rows done. Rows are filled in on the Process tab as the job moves through each stage.`}
        actions={
          jc.drawing_id && (
            <Button size="sm" variant="ghost" asChild>
              <Link to={`/process?q=${encodeURIComponent(jc.drawing_number)}`}>Open in Process</Link>
            </Button>
          )
        }
      >
        {jc.operations.length === 0 ? <Empty compact title="No rows on this card" /> : <JobCardSheets
            jc={jc}
            onToggleSurface={
              canSignOff && !progress.isPending
                ? (t) => {
                    const cur = new Set(jc.surface_treatments)
                    if (cur.has(t)) cur.delete(t)
                    else cur.add(t)
                    progress.mutate({ id: jc.job_card_id, surface_treatments: [...cur] })
                  }
                : undefined
            }
          />}
        {jc.notes && <p className="rounded-lg bg-paper-2 px-4 py-3 text-base text-ink-2">{jc.notes}</p>}
      </Section>

      <Section title="Drawing" description={jc.drawing_file_name ?? undefined}>
        {jc.has_drawing ? (
          <DrawingViewer id={jc.job_card_id} updatedAt={jc.updated_at} name={jc.drawing_file_name} />
        ) : (
          <Empty
            title="No drawing attached"
            description="The part drawing shows here once it is attached to the card."
            action={
              can("jobcards.manage") && (
                <Button size="sm" variant="outline" asChild>
                  <Link to={`/job-cards/${jc.job_card_id}/edit`}>Attach drawing</Link>
                </Button>
              )
            }
          />
        )}
      </Section>
    </Page>
  )
}
