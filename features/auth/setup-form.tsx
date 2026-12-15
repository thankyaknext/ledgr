"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import { FormAlert } from "@/components/ui/form-alert";
import { setupSchema } from "@/lib/validation/auth";
import { completeSetup } from "./actions";

export function SetupForm() {
  const router = useRouter();
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  const { register, handleSubmit, formState } = useForm<z.input<typeof setupSchema>>({
    resolver: zodResolver(setupSchema),
    defaultValues: { orgName: "", fullName: "", email: "", password: "" },
  });
  const onSubmit = handleSubmit((values) =>
    start(async () => {
      const res = await completeSetup(values);
      if (!res.ok) return setError(res.error);
      router.replace(res.data.redirectTo);
      router.refresh();
    }),
  );
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <div>
        <h1 className="auth-title text-2xl font-bold tracking-tight">Set up your shop</h1>
        <p className="mt-1 text-sm text-muted">Create your organization and the owner account. You can invite your team next.</p>
      </div>
      {error ? <FormAlert>{error}</FormAlert> : null}
      <Field label="Shop name" htmlFor="orgName" error={formState.errors.orgName?.message}>
        <Input id="orgName" autoComplete="organization" {...register("orgName")} />
      </Field>
      <Field label="Your name" htmlFor="fullName" error={formState.errors.fullName?.message}>
        <Input id="fullName" autoComplete="name" {...register("fullName")} />
      </Field>
      <Field label="Email" htmlFor="email" error={formState.errors.email?.message}>
        <Input id="email" type="email" autoComplete="username" inputMode="email" autoCapitalize="none" {...register("email")} />
      </Field>
      <Field label="Password" htmlFor="password" hint="At least 8 characters." error={formState.errors.password?.message}>
        <PasswordInput id="password" autoComplete="new-password" {...register("password")} />
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={pending}>
        Create organization
      </Button>
    </form>
  );
}
