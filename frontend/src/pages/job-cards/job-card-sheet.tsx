import { Check } from "lucide-react"
import { fmtDate, fmtNumber } from "@/lib/format"
import { SURFACE_TREATMENTS, type JobCard, type JobCardOperation } from "@/lib/types"
import { cn } from "@/lib/utils"

/*
  The job card exactly as the VE/QA/04 Excel sheets lay it out: two sheets ("Inprocess 1" rows 1-15,
  "Inprocess 2" rows 16-28), same header block, columns and footer. Done rows get a tick; rows the job
  needs but that are not done yet are shaded.
*/

const isSurfaceRow = (o: JobCardOperation) => o.process_name.toLowerCase() === "surface treatment"
const q = (v: number | null) => (v == null ? "" : fmtNumber(v))

const cell = "border border-ink/50 px-1.5 py-1 align-middle"
const head = cn(cell, "bg-paper-3 text-center text-xs font-semibold leading-tight")

function Header({ jc }: { jc: JobCard }) {
  return (
    <table className="w-full border-collapse text-sm">
      <tbody>
        <tr>
          <td className={cn(cell, "w-[38%]")}>
            <span className="font-semibold">Customer :</span> {jc.customer_name}
          </td>
          <td className={cn(cell, "text-center font-semibold")} colSpan={2}>
            VENUS ENGINEERING, Pune - 46
          </td>
          <td className={cn(cell, "w-[26%]")}>
            <span className="font-semibold">Format No. / Date :</span> {jc.format_no} / {fmtDate(jc.created_at)}
          </td>
        </tr>
        <tr>
          <td className={cell}>
            <span className="font-semibold">Part Name:</span> {jc.part_name}
          </td>
          <td className={cn(cell, "text-center font-semibold")} rowSpan={3} colSpan={2}>
            <span className="text-xl tracking-normal">JOB CARD</span>
          </td>
          <td className={cell}>
            <span className="font-semibold">Rev.</span> {jc.revision}
          </td>
        </tr>
        <tr>
          <td className={cell}>
            <span className="font-semibold">Part/Dwg. No. :</span> <span className="font-semibold tnum">{jc.drawing_number}</span>
          </td>
          <td className={cell}>
            <span className="font-semibold">ESTIMATED TIME :</span> {jc.estimated_time}
          </td>
        </tr>
        <tr>
          <td className={cell}>
            <span className="font-semibold">Quantity / Batch :</span> <span className="tnum">{fmtNumber(jc.quantity)}</span>
          </td>
          <td className={cell}>
            <span className="font-semibold">START DATE:</span> {jc.start_date ? fmtDate(jc.start_date) : ""}
          </td>
        </tr>
        <tr>
          <td className={cell} colSpan={3}>
            <span className="font-semibold">P.O./Work Order :</span> <span className="tnum">{jc.po_number}</span>
          </td>
          <td className={cell}>
            <span className="font-semibold">COMPLETION DATE:</span> {jc.completion_date ? fmtDate(jc.completion_date) : ""}
          </td>
        </tr>
      </tbody>
    </table>
  )
}

function Row({ o, jc }: { o: JobCardOperation; jc: JobCard }) {
  const pending = o.required && !o.done
  if (isSurfaceRow(o)) {
    const chosen = new Set(jc.surface_treatments)
    return (
      <tr className={cn(pending && "bg-warning-soft/60")}>
        <td className={cn(cell, "text-center tnum")}>
          <span className="inline-flex items-center gap-1">
            {o.done && <Check className="h-3.5 w-3.5 text-success" aria-label="Done" />}
            {o.sr_no}
          </span>
        </td>
        <td className={cell} colSpan={10}>
          <span className="mr-3 font-semibold">Surface Treatment :</span>
          {SURFACE_TREATMENTS.map((t) => (
            <span key={t} className="mr-3 inline-flex items-center gap-1 whitespace-nowrap">
              <span className={cn("inline-flex h-3.5 w-3.5 items-center justify-center border border-ink/60", chosen.has(t) && "bg-ink text-paper")}>
                {chosen.has(t) && <Check className="h-3 w-3" />}
              </span>
              {t}
            </span>
          ))}
          {jc.surface_treatment_other && <span className="whitespace-nowrap">Other: {jc.surface_treatment_other}</span>}
          {(o.operator_name || o.remarks) && <span className="ml-2 text-ink-3">({[o.operator_name, o.work_date && fmtDate(o.work_date), o.remarks].filter(Boolean).join(", ")})</span>}
        </td>
      </tr>
    )
  }
  return (
    <tr className={cn(pending && "bg-warning-soft/60")}>
      <td className={cn(cell, "text-center tnum")}>
        <span className="inline-flex items-center gap-1">
          {o.done && <Check className="h-3.5 w-3.5 text-success" aria-label="Done" />}
          {o.sr_no}
        </span>
      </td>
      <td className={cell}>{o.machine_name}</td>
      <td className={cell}>{o.process_name}</td>
      <td className={cn(cell, "text-center tnum")}>{o.sequence_no ?? ""}</td>
      <td className={cell}>{o.operator_name}</td>
      <td className={cn(cell, "whitespace-nowrap tnum")}>{o.work_date ? fmtDate(o.work_date) : ""}</td>
      <td className={cell}>{o.required_dimension}</td>
      <td className={cell}>{o.observation}</td>
      <td className={cn(cell, "text-center tnum")}>{q(o.qty_inspected)}</td>
      <td className={cn(cell, "text-center tnum")}>{q(o.qty_accepted)}</td>
      <td className={cn(cell, "text-center tnum")}>{q(o.qty_rework)}</td>
      <td className={cn(cell, "text-center tnum", (o.qty_rejected ?? 0) > 0 && "font-semibold text-danger")}>{q(o.qty_rejected)}</td>
      <td className={cell}>{o.remarks}</td>
    </tr>
  )
}

function Sheet({ jc, rows, title, footer }: { jc: JobCard; rows: JobCardOperation[]; title: string; footer: "1" | "2" }) {
  return (
    <section className="job-card-sheet space-y-0 overflow-x-auto rounded-sm bg-paper text-ink" aria-label={title}>
      <div className="min-w-[980px]">
        <Header jc={jc} />
        <table className="w-full border-collapse text-sm">
          <colgroup>
            <col className="w-[52px]" />
            <col className="w-[110px]" />
            <col className="w-[110px]" />
            <col className="w-[72px]" />
            <col className="w-[120px]" />
            <col className="w-[86px]" />
            <col />
            <col />
            <col className="w-[56px]" />
            <col className="w-[60px]" />
            <col className="w-[56px]" />
            <col className="w-[60px]" />
            <col className="w-[110px]" />
          </colgroup>
          <thead>
            <tr>
              <th className={head} rowSpan={2}>SR. No.</th>
              <th className={head} rowSpan={2}>Machine Name</th>
              <th className={head} rowSpan={2}>Process</th>
              <th className={head} rowSpan={2}>Process Sequence No.</th>
              <th className={head} rowSpan={2}>Operator Name</th>
              <th className={head} rowSpan={2}>Date</th>
              <th className={head} rowSpan={2}>Required Dimension (L/W/T)</th>
              <th className={head} rowSpan={2}>Observation</th>
              <th className={head} rowSpan={2}>Qty. Inspt'd</th>
              <th className={head} colSpan={3}>Inspection Result</th>
              <th className={head} rowSpan={2}>Remarks</th>
            </tr>
            <tr>
              <th className={head}>Accepted</th>
              <th className={head}>Rework</th>
              <th className={head}>Rejected</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((o) => (
              <Row key={o.operation_id ?? o.sr_no} o={o} jc={jc} />
            ))}
            {rows.length === 0 && (
              <tr>
                <td className={cn(cell, "py-3 text-center text-ink-3")} colSpan={13}>
                  No rows on this sheet
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <table className="w-full border-collapse text-sm">
          <tbody>
            {footer === "1" ? (
              <>
                <tr>
                  <td className={cn(cell, "w-1/2")}>
                    <span className="font-semibold">Machine Down Time:</span> {jc.machine_down_time}
                  </td>
                  <td className={cell}>
                    <span className="font-semibold">Inspected By :</span> {jc.inspected_by}
                  </td>
                </tr>
                <tr>
                  <td className={cell}>
                    <span className="font-semibold">Prepared by:</span> {jc.prepared_by}
                  </td>
                  <td className={cell}>
                    <span className="font-semibold">Approved By :</span> {jc.approved_by}
                  </td>
                </tr>
              </>
            ) : (
              <>
                <tr>
                  <td className={cn(cell, "w-1/2")}>
                    <span className="font-semibold">Machine Down Time:</span> {jc.machine_down_time}
                  </td>
                  <td className={cell}>
                    <span className="font-semibold">Inspected By :</span> {jc.inspected_by}
                  </td>
                </tr>
                <tr>
                  <td className={cell}>
                    <span className="font-semibold">Prepared by:</span> {jc.prepared_by}
                  </td>
                  <td className={cell}>
                    <span className="font-semibold">Approved By :</span> {jc.approved_by}
                  </td>
                </tr>
              </>
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export function JobCardSheets({ jc }: { jc: JobCard }) {
  const sheet1 = jc.operations.filter((o) => (o.sr_no ?? 0) <= 15)
  const sheet2 = jc.operations.filter((o) => (o.sr_no ?? 0) > 15)
  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h3 className="text-sm font-medium text-ink-3">Sheet 1 · Inprocess 1</h3>
        <Sheet jc={jc} rows={sheet1} title="Inprocess 1" footer="1" />
      </div>
      <div className="space-y-2 print:break-before-page">
        <h3 className="text-sm font-medium text-ink-3">Sheet 2 · Inprocess 2</h3>
        <Sheet jc={jc} rows={sheet2} title="Inprocess 2" footer="2" />
      </div>
      <p className="flex flex-wrap items-center gap-4 text-sm text-ink-3 print:hidden">
        <span className="inline-flex items-center gap-1.5">
          <Check className="h-3.5 w-3.5 text-success" /> done
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-5 bg-warning-soft" /> needed, not done yet
        </span>
        <span>Rows are filled in on the Process tab as the job moves through each stage.</span>
      </p>
    </div>
  )
}
