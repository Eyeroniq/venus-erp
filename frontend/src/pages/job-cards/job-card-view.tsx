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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Empty, ErrorState, Facts, Nil, Page, PageHeader, Pill, Section } from "@/components/common"
import { useConfirm } from "@/components/confirm-dialog"
import { useAuth } from "@/lib/auth"
import { fmtDate, fmtDateTime, fmtNumber } from "@/lib/format"
import { useDeleteJobCard, useJobCard, useJobCardDrawing } from "@/lib/queries"
import { SURFACE_TREATMENTS } from "@/lib/types"
import { cn } from "@/lib/utils"
import { jobCardTone } from "./job-cards-page"

const q = (v: number | null) => (v == null ? <Nil>None</Nil> : fmtNumber(v))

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

  const treatments = [...jc.surface_treatments, ...(jc.surface_treatment_other ? [jc.surface_treatment_other] : [])]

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
          { label: "Processes", value: `${jc.operations_done} of ${jc.operation_count}`, hint: "rows with operator and inspection" },
        ]}
      />

      {jc.po_id && (
        <p className="text-base text-ink-3">
          From purchase order{" "}
          <Link to={`/purchase/${jc.po_id}`} className="text-foreground underline underline-offset-2">
            {jc.po_id}
          </Link>
          .
        </p>
      )}

      <div className="grid gap-10 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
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

        <div className="space-y-10">
          <Section title="Surface treatment">
            <ul className="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
              {SURFACE_TREATMENTS.map((t) => {
                const on = jc.surface_treatments.includes(t)
                return (
                  <li key={t} className={cn("flex items-center gap-2 text-base", on ? "font-medium" : "text-ink-3")}>
                    <span className={cn("flex h-4 w-4 items-center justify-center rounded-[4px] border", on ? "border-foreground bg-foreground text-paper" : "border-input/60")}>
                      {on && <Check className="h-3 w-3" />}
                    </span>
                    {t}
                  </li>
                )
              })}
              {jc.surface_treatment_other && (
                <li className="flex items-center gap-2 text-base font-medium">
                  <span className="flex h-4 w-4 items-center justify-center rounded-[4px] border border-foreground bg-foreground text-paper">
                    <Check className="h-3 w-3" />
                  </span>
                  Other: {jc.surface_treatment_other}
                </li>
              )}
            </ul>
            {treatments.length === 0 && <p className="text-base text-ink-3">None selected.</p>}
          </Section>

          <Section title="Sign-off">
            <dl className="grid grid-cols-2 gap-x-8 gap-y-4">
              {[
                ["Machine down time", jc.machine_down_time],
                ["Prepared by", jc.prepared_by],
                ["Inspected by", jc.inspected_by],
                ["Approved by", jc.approved_by],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-sm text-ink-3">{label}</dt>
                  <dd className="mt-0.5 text-md">{value || <Nil>Not filled</Nil>}</dd>
                </div>
              ))}
            </dl>
            {jc.notes && <p className="rounded-lg bg-paper-2 px-4 py-3 text-base text-ink-2">{jc.notes}</p>}
          </Section>
        </div>
      </div>

      <Section title="Processes" description={`${jc.operation_count} rows in the order they are done.`}>
        {jc.operations.length === 0 ? (
          <Empty compact title="No processes on this card" />
        ) : (
          <Table className="min-w-[1200px]">
            <TableHeader>
              <TableRow>
                <TableHead>Sr.</TableHead>
                <TableHead>Machine</TableHead>
                <TableHead>Process</TableHead>
                <TableHead>Seq.</TableHead>
                <TableHead>Operator</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Required dimension</TableHead>
                <TableHead>Observation</TableHead>
                <TableHead className="text-right">Qty insp.</TableHead>
                <TableHead className="text-right">Accepted</TableHead>
                <TableHead className="text-right">Rework</TableHead>
                <TableHead className="text-right">Rejected</TableHead>
                <TableHead>Remarks</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {jc.operations.map((o) => (
                <TableRow key={o.operation_id}>
                  <TableCell className="tnum text-ink-3">{o.sr_no}</TableCell>
                  <TableCell className="whitespace-nowrap">{o.machine_name}</TableCell>
                  <TableCell className="whitespace-nowrap font-medium">{o.process_name}</TableCell>
                  <TableCell className="tnum">{o.sequence_no ?? <Nil>None</Nil>}</TableCell>
                  <TableCell className="whitespace-nowrap">{o.operator_name ?? <Nil>Not assigned</Nil>}</TableCell>
                  <TableCell className="whitespace-nowrap">{o.work_date ? fmtDate(o.work_date) : <Nil>None</Nil>}</TableCell>
                  <TableCell>{o.required_dimension ?? <Nil>None</Nil>}</TableCell>
                  <TableCell>{o.observation ?? <Nil>None</Nil>}</TableCell>
                  <TableCell className="text-right tnum">{q(o.qty_inspected)}</TableCell>
                  <TableCell className="text-right tnum">{q(o.qty_accepted)}</TableCell>
                  <TableCell className="text-right tnum">{q(o.qty_rework)}</TableCell>
                  <TableCell className={cn("text-right tnum", (o.qty_rejected ?? 0) > 0 && "font-medium text-danger")}>{q(o.qty_rejected)}</TableCell>
                  <TableCell>{o.remarks ?? <Nil>None</Nil>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Section>
    </Page>
  )
}
