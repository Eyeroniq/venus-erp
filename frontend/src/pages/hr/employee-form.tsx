import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Field } from "@/components/common"
import { useMemo } from "react"
import { Checkbox } from "@/components/ui/checkbox"
import { useProcesses, useUserGroups } from "@/lib/queries"
import type { User } from "@/lib/types"

export interface EmployeeFormState {
  full_name: string
  username: string
  password: string
  user_group: string
  position: string
  email: string
  phone_number: string
  is_active: boolean
  process_ids: number[]
}

export const employeeFromUser = (u?: User | null): EmployeeFormState => ({
  full_name: u?.full_name ?? "",
  username: u?.username ?? "",
  password: "",
  user_group: u ? String(u.user_group) : "",
  position: u?.position ?? "",
  email: u?.email ?? "",
  phone_number: u?.phone_number ?? "",
  is_active: u?.is_active ?? true,
  process_ids: u?.process_ids ?? [],
})

export function EmployeeFields({
  form,
  setForm,
  editing,
  canManage,
}: {
  form: EmployeeFormState
  setForm: (f: EmployeeFormState) => void
  editing?: boolean
  canManage: boolean
}) {
  const { data: groups = [] } = useUserGroups()
  const set = (k: keyof EmployeeFormState) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value })
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" required htmlFor="e-name">
          <Input id="e-name" name="name" autoComplete="off" value={form.full_name} onChange={set("full_name")} required />
        </Field>
        <Field label="Position" htmlFor="e-pos">
          <Input id="e-pos" value={form.position} onChange={set("position")} placeholder="CNC operator" />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Username" required htmlFor="e-user" hint={editing ? "Usernames cannot be changed." : "Used to sign in. At least 3 characters."}>
          <Input id="e-user" value={form.username} onChange={set("username")} required minLength={3} disabled={editing} autoComplete="off" />
        </Field>
        <Field label={editing ? "New password" : "Password"} required={!editing} htmlFor="e-pass" hint={editing ? "Leave blank to keep the current password." : "At least 6 characters."}>
          <Input id="e-pass" type="password" value={form.password} onChange={set("password")} required={!editing} minLength={6} autoComplete="new-password" />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Email" htmlFor="e-email">
          <Input id="e-email" type="email" name="email" autoComplete="off" value={form.email} onChange={set("email")} />
        </Field>
        <Field label="Phone" htmlFor="e-phone">
          <Input id="e-phone" type="tel" inputMode="tel" name="phone" autoComplete="off" value={form.phone_number} onChange={set("phone_number")} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Group" required hint={canManage ? "Admins manage employees and settings; workers receive tasks." : "Only admins can change this."}>
          <Select value={form.user_group} onValueChange={(v) => setForm({ ...form, user_group: v })} disabled={!canManage}>
            <SelectTrigger>
              <SelectValue placeholder="Choose a group" />
            </SelectTrigger>
            <SelectContent>
              {groups.map((g) => (
                <SelectItem key={g.id} value={String(g.id)}>
                  {g.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        {editing && canManage && (
          <Field label="Account">
            <label className="flex h-9 items-center gap-3 text-base">
              <Switch checked={form.is_active} onCheckedChange={(v) => setForm({ ...form, is_active: v })} /> {form.is_active ? "Active" : "Deactivated"}
            </label>
          </Field>
        )}
      </div>
      {canManage && <OperatorRoles value={form.process_ids} onChange={(ids) => setForm({ ...form, process_ids: ids })} />}
    </div>
  )
}

/** Operator roles: which processes this person is qualified to run. */
function OperatorRoles({ value, onChange }: { value: number[]; onChange: (ids: number[]) => void }) {
  const { data: processes = [] } = useProcesses()
  const byMachine = useMemo(() => {
    const m = new Map<string, typeof processes>()
    for (const p of processes) m.set(p.machine_name, [...(m.get(p.machine_name) ?? []), p])
    return [...m.entries()]
  }, [processes])
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium text-ink-2">
        Operations this person can run <span className="text-ink-3">({value.length} selected)</span>
      </legend>
      <p className="text-sm text-ink-3">They are suggested first as the operator for these rows on job cards. Add new processes in Settings.</p>
      <div className="grid max-h-64 gap-x-6 gap-y-3 overflow-y-auto rounded-lg border border-rule p-3 sm:grid-cols-2 lg:grid-cols-3">
        {byMachine.map(([machine, list]) => (
          <div key={machine}>
            <div className="mb-1 text-sm font-medium text-ink-3">{machine}</div>
            {list.map((p) => (
              <label key={p.process_id} className="flex items-center gap-2 py-0.5 text-base">
                <Checkbox
                  checked={value.includes(p.process_id)}
                  onCheckedChange={(c) => onChange(c ? [...value, p.process_id] : value.filter((x) => x !== p.process_id))}
                />
                {p.process_name}
              </label>
            ))}
          </div>
        ))}
      </div>
    </fieldset>
  )
}

export function toUserInput(f: EmployeeFormState, editing: boolean) {
  return {
    ...(editing ? {} : { username: f.username.trim() }),
    ...(f.password ? { password: f.password } : {}),
    user_group: f.user_group ? Number(f.user_group) : undefined,
    full_name: f.full_name.trim() || null,
    position: f.position.trim() || null,
    email: f.email.trim() || null,
    phone_number: f.phone_number.trim() || null,
    ...(editing ? { is_active: f.is_active } : {}),
    process_ids: f.process_ids,
  }
}
