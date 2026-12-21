import { Link, useNavigate, useParams } from "react-router-dom"
import { Download, ExternalLink, MoreHorizontal, Pencil, Printer, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Skeleton } from "@/components/ui/skeleton"
import { Empty, ErrorState, Facts, Nil, Page, PageHeader, Pill, Section } from "@/components/common"
import { useConfirm } from "@/components/confirm-dialog"
import { useAuth } from "@/lib/auth"
import { fmtDate, fmtDateTime, fmtNumber } from "@/lib/format"
import { useDeleteJobCard, useJobCard, useJobCardDrawing } from "@/lib/queries"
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
          { label: "Processes", value: `${jc.operations_done} of ${jc.operation_count}`, hint: "needed rows done" },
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
        {jc.operations.length === 0 ? <Empty compact title="No rows on this card" /> : <JobCardSheets jc={jc} />}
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
