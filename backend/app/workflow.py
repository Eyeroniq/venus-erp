"""A job follows the process sequence set on its job card.

The job's current step is the needed row with the lowest sequence number that is not done yet.
Its shop-floor stage (the Process tab it appears on) is that row's stage; when every needed row
is done the job waits at 7 (quality check and dispatch).
"""

from datetime import datetime

from app.models import Drawing, JobCard, JobCardOperation

QC_STAGE = 7


def step_order(op: JobCardOperation) -> tuple[int, int]:
    return (op.sequence_no if op.sequence_no is not None else 10_000, op.sr_no or 0)


def route(jc: JobCard | None) -> list[JobCardOperation]:
    """Needed rows in the order the job goes through them."""
    if not jc:
        return []
    return sorted((o for o in jc.operations if o.required), key=step_order)


def current_step(jc: JobCard | None) -> JobCardOperation | None:
    return next((o for o in route(jc) if not o.done), None)


def sync_stage(drawing: Drawing, jc: JobCard | None) -> bool:
    """Put the job on the tab of its current step. Returns True if the stage changed."""
    if drawing.stage >= QC_STAGE or not jc:
        return False
    steps = route(jc)
    if not steps:
        return False
    step = current_step(jc)
    target = (step.stage or drawing.stage) if step else QC_STAGE
    if target != drawing.stage:
        drawing.stage = target
        drawing.stage_updated_at = datetime.now()
        return True
    return False
