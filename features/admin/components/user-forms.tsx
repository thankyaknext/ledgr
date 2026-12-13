"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { Switch } from "@/components/ui/switch";
import { FormAlert } from "@/components/ui/form-alert";
import { ROLE_LABEL, type AppRole } from "@/lib/auth/roles";
import { cn } from "@/lib/utils";
import { inviteUser, setTemporaryPassword, updateMember } from "../user-actions";

type Dept = { key: string; name: string };

function DeptPicker({ departments, value, onChange, disabled }: { departments: Dept[]; value: string[]; onChange: (v: string[]) => void; disabled?: boolean }) {
  return (
    <fieldset disabled={disabled}>
      <legend className="mb-1.5 text-sm font-medium">Departments</legend>
      <div className="flex flex-wrap gap-2">
        {departments.map((d) => {
          const on = value.includes(d.key);
          return (
            <button
              type="button"
              key={d.key}
              aria-pressed={on}
              onClick={() => onChange(on ? value.filter((k) => k !== d.key) : [...value, d.key])}
              className={cn(
                "h-10 rounded-md border px-3 text-sm transition-colors disabled:opacity-50",
                on ? "border-accent bg-accent-soft font-medium text-accent" : "border-border-strong text-muted hover:bg-surface",
              )}
            >
              {d.name}
            </button>
          );
        })}
      </div>
      {disabled ? <p className="mt-1 text-xs text-muted">Admins and owners can work in every department.</p> : null}
    </fieldset>
  );
}

export function InviteUserButton({ departments, roles }: { departments: Dept[]; roles: AppRole[] }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [mode, setMode] = React.useState<"invite" | "create">("invite");
  const [v, setV] = React.useState({ email: "", fullName: "", jobTitle: "", role: "operator" as AppRole, departments: [] as string[], tempPassword: "" });
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  const broad = v.role === "admin" || v.role === "owner";

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button><UserPlus /> Add person</Button>
      </DialogTrigger>
      <DialogContent title="Add a person" description="Public sign-up is off. People join only when you add them here.">
        <form
          className="space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            setErrors({});
            start(async () => {
              const res = await inviteUser({ mode, ...v, departments: broad ? [] : v.departments });
              if (!res.ok) {
                setError(res.error);
                setErrors(res.fieldErrors ?? {});
                return;
              }
              toast.success(res.message ?? "Added");
              setOpen(false);
              setV({ email: "", fullName: "", jobTitle: "", role: "operator", departments: [], tempPassword: "" });
              router.refresh();
            });
          }}
        >
          <div className="grid grid-cols-2 gap-1 rounded-md bg-surface p-1" role="radiogroup" aria-label="How to add">
            {(["invite", "create"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={mode === m}
                onClick={() => setMode(m)}
                className={cn("h-10 rounded-sm text-sm font-medium", mode === m ? "bg-canvas shadow-sm" : "text-muted")}
              >
                {m === "invite" ? "Email invitation" : "Temporary password"}
              </button>
            ))}
          </div>
          {error ? <FormAlert>{error}</FormAlert> : null}
          <Field label="Full name" htmlFor="inv-name" error={errors.fullName} required>
            <Input id="inv-name" value={v.fullName} onChange={(e) => setV({ ...v, fullName: e.target.value })} />
          </Field>
          <Field label="Job title" htmlFor="inv-title" hint="Shown on the user list, e.g. Machinist.">
            <Input id="inv-title" value={v.jobTitle} onChange={(e) => setV({ ...v, jobTitle: e.target.value })} />
          </Field>
          <Field label="Email" htmlFor="inv-email" error={errors.email} required>
            <Input id="inv-email" type="email" inputMode="email" autoCapitalize="none" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} />
          </Field>
          {mode === "create" ? (
            <Field label="Temporary password" htmlFor="inv-pw" hint="Share it in person. They can change it under Account." error={errors.tempPassword} required>
              <PasswordInput id="inv-pw" autoComplete="new-password" value={v.tempPassword} onChange={(e) => setV({ ...v, tempPassword: e.target.value })} />
            </Field>
          ) : null}
          <Field label="Role" htmlFor="inv-role">
            <NativeSelect id="inv-role" value={v.role} onChange={(e) => setV({ ...v, role: e.target.value as AppRole })}>
              {roles.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
            </NativeSelect>
          </Field>
          <DeptPicker departments={departments} value={v.departments} onChange={(d) => setV({ ...v, departments: d })} disabled={broad} />
          <Button type="submit" size="lg" className="w-full" loading={pending}>
            {mode === "invite" ? "Send invitation" : "Create user"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function EditMemberButton({
  member,
  departments,
  roles,
  isSelf,
}: {
  member: { membershipId: string; name: string; jobTitle: string; role: AppRole; active: boolean; departments: string[] };
  departments: Dept[];
  roles: AppRole[];
  isSelf: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [v, setV] = React.useState(member);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  const broad = v.role === "admin" || v.role === "owner";
  const roleOptions = roles.includes(member.role) ? roles : [member.role, ...roles];
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm">Edit</Button>
      </DialogTrigger>
      <DialogContent title={`Edit ${member.name}`}>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            setError(null);
            start(async () => {
              const res = await updateMember({ ...v, departments: broad ? [] : v.departments });
              if (!res.ok) return setError(res.error);
              toast.success(res.message ?? "Saved");
              setOpen(false);
              router.refresh();
            });
          }}
        >
          {error ? <FormAlert>{error}</FormAlert> : null}
          <Field label="Job title" htmlFor={`title-${member.membershipId}`}>
            <Input id={`title-${member.membershipId}`} value={v.jobTitle} onChange={(e) => setV({ ...v, jobTitle: e.target.value })} />
          </Field>
          <Field label="Role" htmlFor={`role-${member.membershipId}`}>
            <NativeSelect id={`role-${member.membershipId}`} disabled={isSelf} value={v.role} onChange={(e) => setV({ ...v, role: e.target.value as AppRole })}>
              {roleOptions.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
            </NativeSelect>
          </Field>
          <DeptPicker departments={departments} value={v.departments} onChange={(d) => setV({ ...v, departments: d })} disabled={broad} />
          <div className="flex min-h-12 items-center justify-between rounded-md border border-border px-3">
            <div>
              <label htmlFor={`active-${member.membershipId}`} className="text-sm font-medium">Active</label>
              <p className="text-xs text-muted">Turning this off removes access immediately.</p>
            </div>
            <Switch id={`active-${member.membershipId}`} disabled={isSelf} checked={v.active} onCheckedChange={(c) => setV({ ...v, active: c })} />
          </div>
          <Button type="submit" size="lg" className="w-full" loading={pending}>Save</Button>
        </form>
        {isSelf ? null : <TempPasswordSection membershipId={member.membershipId} name={member.name} />}
      </DialogContent>
    </Dialog>
  );
}

/** Readable random password: no 0/O, 1/l/I. */
function generatePassword(): string {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  const buf = new Uint32Array(10);
  crypto.getRandomValues(buf);
  const body = Array.from(buf, (n) => chars[n % chars.length]).join("");
  return `${body.slice(0, 5)}-${body.slice(5)}`;
}

function TempPasswordSection({ membershipId, name }: { membershipId: string; name: string }) {
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  const id = `temp-pw-${membershipId}`;
  return (
    <form
      className="mt-6 space-y-3 border-t border-border pt-5"
      aria-label="Set temporary password"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        setDone(null);
        start(async () => {
          const res = await setTemporaryPassword({ membershipId, password });
          if (!res.ok) return setError(res.fieldErrors?.password ?? res.error);
          setDone(password);
          setPassword("");
          toast.success(res.message ?? "Temporary password set");
        });
      }}
    >
      <div>
        <h3 className="text-sm font-semibold">Set temporary password</h3>
        <p className="text-xs text-muted">For when {name} forgets theirs. No email is sent.</p>
      </div>
      {error ? <FormAlert>{error}</FormAlert> : null}
      {done ? (
        <div role="status" className="rounded-md border border-border bg-surface px-3 py-2 text-sm">
          New password for {name}: <span className="font-mono font-semibold" data-testid="temp-password">{done}</span>
          <p className="text-xs text-muted">Give it to them in person. They can change it under Account.</p>
        </div>
      ) : null}
      <Field label="New temporary password" htmlFor={id}>
        <div className="flex gap-2">
          <div className="min-w-0 flex-1">
            <PasswordInput id={id} value={password} autoComplete="new-password" onChange={(e) => setPassword(e.target.value)} />
          </div>
          <Button type="button" variant="secondary" onClick={() => { setPassword(generatePassword()); setDone(null); }}>Generate</Button>
        </div>
      </Field>
      <Button type="submit" variant="secondary" className="w-full" loading={pending} disabled={password.length < 8}>Set password</Button>
    </form>
  );
}
