"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { PasswordInput } from "@/components/ui/password-input";
import { FormAlert } from "@/components/ui/form-alert";
import { resetSchema } from "@/lib/validation/auth";
import { updatePassword } from "./actions";
import { HOME_PATH } from "@/lib/features";

export function ResetForm({ welcome, email }: { welcome: boolean; email: string }) {
  const router = useRouter();
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  const { register, handleSubmit, formState } = useForm<z.input<typeof resetSchema>>({
    resolver: zodResolver(resetSchema),
    defaultValues: { password: "", confirm: "" },
  });
  const onSubmit = handleSubmit((values) =>
    start(async () => {
      const res = await updatePassword(values);
      if (!res.ok) return setError(res.error);
      toast.success(welcome ? "Welcome aboard. Your password is set." : "Password updated.");
      router.replace(HOME_PATH);
      router.refresh();
    }),
  );
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold">{welcome ? "Set your password" : "Choose a new password"}</h1>
        <p className="mt-1 text-sm text-muted">For {email}. Use at least 8 characters.</p>
      </div>
      {error ? <FormAlert>{error}</FormAlert> : null}
      {/* Hidden username helps password managers save the right account. */}
      <input type="email" autoComplete="username" value={email} readOnly hidden />
      <Field label="New password" htmlFor="password" error={formState.errors.password?.message}>
        <PasswordInput id="password" autoComplete="new-password" {...register("password")} />
      </Field>
      <Field label="Confirm new password" htmlFor="confirm" error={formState.errors.confirm?.message}>
        <PasswordInput id="confirm" autoComplete="new-password" {...register("confirm")} />
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        {welcome ? "Set password and continue" : "Update password"}
      </Button>
    </form>
  );
}
