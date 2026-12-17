import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { Field } from "@/components/common"
import { useUserGroups } from "@/lib/queries"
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
    <div className="space-y-5">
      <div className="grid gap-5 md:grid-cols-2">
        <Field label="Full name *" htmlFor="e-name">
          <Input id="e-name" value={form.full_name} onChange={set("full_name")} required />
        </Field>
        <Field label="Position" htmlFor="e-pos">
          <Input id="e-pos" value={form.position} onChange={set("position")} placeholder="e.g. CNC Operator" />
        </Field>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <Field label="Username *" htmlFor="e-user" hint={editing ? "Usernames cannot be changed." : "Used to sign in."}>
          <Input id="e-user" value={form.username} onChange={set("username")} required minLength={3} disabled={editing} autoComplete="off" />
        </Field>
        <Field label={editing ? "New password" : "Password *"} htmlFor="e-pass" hint={editing ? "Leave blank to keep the current password." : "At least 6 characters."}>
          <Input id="e-pass" type="password" value={form.password} onChange={set("password")} required={!editing} minLength={6} autoComplete="new-password" />
        </Field>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <Field label="Email" htmlFor="e-email">
          <Input id="e-email" type="email" value={form.email} onChange={set("email")} />
        </Field>
        <Field label="Phone" htmlFor="e-phone">
          <Input id="e-phone" value={form.phone_number} onChange={set("phone_number")} />
        </Field>
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        <Field label="Department / role *" hint={canManage ? "Admins can manage employees and task types." : "Only admins can change this."}>
          <Select value={form.user_group} onValueChange={(v) => setForm({ ...form, user_group: v })} disabled={!canManage}>
            <SelectTrigger>
              <SelectValue placeholder="Select group" />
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
            <label className="flex h-10 items-center gap-3 text-sm">
              <Switch checked={form.is_active} onCheckedChange={(v) => setForm({ ...form, is_active: v })} /> {form.is_active ? "Active" : "Deactivated"}
            </label>
          </Field>
        )}
      </div>
    </div>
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
  }
}
