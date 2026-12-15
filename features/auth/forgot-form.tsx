"use client";
import * as React from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { FormAlert } from "@/components/ui/form-alert";
import { forgotSchema } from "@/lib/validation/auth";
import { requestPasswordReset } from "./actions";

export function ForgotForm() {
  const [result, setResult] = React.useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [pending, start] = React.useTransition();
  const { register, handleSubmit, formState } = useForm<z.input<typeof forgotSchema>>({
    resolver: zodResolver(forgotSchema),
    defaultValues: { email: "" },
  });
  const onSubmit = handleSubmit((values) =>
    start(async () => {
      const res = await requestPasswordReset(values);
      setResult(res.ok ? { tone: "success", text: res.message ?? "" } : { tone: "error", text: res.error });
    }),
  );
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <div>
        <h1 className="auth-title text-2xl font-bold tracking-tight">Reset your password</h1>
        <p className="mt-1 text-sm text-muted">Enter the email you sign in with. We will send a link to choose a new password.</p>
      </div>
      {result ? <FormAlert tone={result.tone}>{result.text}</FormAlert> : null}
      <Field label="Email" htmlFor="email" error={formState.errors.email?.message}>
        <Input id="email" type="email" autoComplete="username" inputMode="email" autoCapitalize="none" {...register("email")} />
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        Send reset link
      </Button>
      <div className="text-center">
        <Link href="/" className="text-sm font-medium text-accent hover:underline">Back to sign in</Link>
      </div>
    </form>
  );
}
