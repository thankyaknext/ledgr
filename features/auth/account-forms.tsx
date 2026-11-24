"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { FormAlert } from "@/components/ui/form-alert";
import { changePassword, updateProfileName } from "./account-actions";

export function NameForm({ initial }: { initial: string }) {
  const router = useRouter();
  const [name, setName] = React.useState(initial);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  return (
    <form
      className="flex flex-col gap-3 sm:flex-row sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await updateProfileName(name);
          if (!res.ok) return setError(res.error);
          setError(null);
          toast.success(res.message ?? "Saved");
          router.refresh();
        });
      }}
    >
      <Field label="Full name" htmlFor="acct-name" error={error ?? undefined} className="flex-1">
        <Input id="acct-name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Button type="submit" variant="secondary" loading={pending}>Save name</Button>
    </form>
  );
}

export function PasswordForm({ email }: { email: string }) {
  const [current, setCurrent] = React.useState("");
  const [next, setNext] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await changePassword(current, next);
          if (!res.ok) return setError(res.error);
          setError(null);
          setCurrent("");
          setNext("");
          toast.success(res.message ?? "Changed");
        });
      }}
    >
      {error ? <FormAlert>{error}</FormAlert> : null}
      <input type="email" autoComplete="username" value={email} readOnly hidden />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Current password" htmlFor="pw-cur">
          <PasswordInput id="pw-cur" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        </Field>
        <Field label="New password" htmlFor="pw-new" hint="At least 8 characters.">
          <PasswordInput id="pw-new" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
        </Field>
      </div>
      <Button type="submit" variant="secondary" loading={pending}>Change password</Button>
    </form>
  );
}
