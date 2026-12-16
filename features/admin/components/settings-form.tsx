"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { MonitorSmartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect, NumberInput } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { FormAlert } from "@/components/ui/form-alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { saveSettings } from "../settings-actions";

export interface SettingsValue {
  orgName: string;
  timezone: string;
  week_starts_on: number;
  geofence_mode: "strict" | "lenient";
  max_accuracy_m: number;
  open_entry_limit_hours: number;
  presence_code_enabled: boolean;
  presence_code_period_s: number;
  inspection_warn_fraction: number;
  traveler_enabled: boolean;
  traveler_require_clock_in: boolean;
  traveler_require_heat_lot: boolean;
  traveler_require_carrier: boolean;
  traveler_qr_size_in: number;
  departments: { key: string; name: string; enabled: boolean }[];
}

export function SettingsForm({ initial, isOwner, explainer, networks }: { initial: SettingsValue; isOwner: boolean; explainer: React.ReactNode; networks?: React.ReactNode }) {
  const router = useRouter();
  const [v, setV] = React.useState(initial);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  const set = <K extends keyof SettingsValue>(k: K, val: SettingsValue[K]) => setV((s) => ({ ...s, [k]: val }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    start(async () => {
      const res = await saveSettings({
        ...v,
        orgName: isOwner ? v.orgName : undefined,
        departments: Object.fromEntries(v.departments.map((d) => [d.key, d.enabled])),
      });
      if (!res.ok) return setError(res.fieldErrors ? `${res.error} ${Object.values(res.fieldErrors).join(" ")}` : res.error);
      toast.success(res.message ?? "Saved");
      router.refresh();
    });
  };

  return (
    <form onSubmit={submit} className="space-y-6" noValidate>
      {error ? <FormAlert>{error}</FormAlert> : null}

      <Card>
        <CardHeader className="rounded-t-lg border-b border-border bg-band pb-3 sm:pb-3 pt-3 sm:pt-3"><div><CardTitle>Organization</CardTitle><CardDescription>Name, timezone and week settings used for timesheets.</CardDescription></div></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <Field label="Organization name" htmlFor="orgName" hint={isOwner ? undefined : "Only an owner can rename the organization."}>
            <Input id="orgName" value={v.orgName} disabled={!isOwner} onChange={(e) => set("orgName", e.target.value)} />
          </Field>
          <Field label="Timezone" htmlFor="tz" hint="IANA name, e.g. America/Edmonton (Alberta).">
            <Input id="tz" value={v.timezone} onChange={(e) => set("timezone", e.target.value)} />
          </Field>
          <Field label="Week starts on" htmlFor="wk">
            <NativeSelect id="wk" value={v.week_starts_on} onChange={(e) => set("week_starts_on", Number(e.target.value))}>
              {["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((d, i) => <option key={d} value={i}>{d}</option>)}
            </NativeSelect>
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="rounded-t-lg border-b border-border bg-band pb-3 sm:pb-3 pt-3 sm:pt-3"><div><CardTitle>Clock-in verification</CardTitle><CardDescription>How strictly the server checks location before accepting a punch.</CardDescription></div></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field
              label="Fence mode"
              htmlFor="mode"
              hint={v.geofence_mode === "strict" ? "Strict: distance + accuracy must fit inside the radius." : "Lenient: the reported point must be inside the radius."}
            >
              <NativeSelect id="mode" value={v.geofence_mode} onChange={(e) => set("geofence_mode", e.target.value as "strict" | "lenient")}>
                <option value="strict">Strict (recommended)</option>
                <option value="lenient">Lenient</option>
              </NativeSelect>
            </Field>
            <Field label="Max GPS accuracy" htmlFor="acc" hint="Readings less precise than this are rejected. Sites can override.">
              <NumberInput id="acc" unit="m" integer value={String(v.max_accuracy_m)} onChange={(e) => set("max_accuracy_m", Number(e.target.value.replace(/\D/g, "")) || 0)} />
            </Field>
            <Field label="Flag entries open longer than" htmlFor="open" hint="Forgotten clock-outs go to the review queue.">
              <NumberInput id="open" unit="h" integer value={String(v.open_entry_limit_hours)} onChange={(e) => set("open_entry_limit_hours", Number(e.target.value.replace(/\D/g, "")) || 0)} />
            </Field>
          </div>
          <div className="rounded-md border border-border p-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <label htmlFor="presence" className="text-sm font-medium">Require the rotating entrance code</label>
                <p className="mt-0.5 text-sm text-muted">
                  A 6-digit code shown on a screen at the shop entrance must be entered with every punch. It changes every few
                  seconds, so it only works for someone standing in front of it. This is the strongest protection a web app has
                  against fake GPS.
                </p>
              </div>
              <Switch id="presence" checked={v.presence_code_enabled} onCheckedChange={(c) => set("presence_code_enabled", c)} />
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-[200px_1fr] sm:items-end">
              <Field label="Code changes every" htmlFor="period">
                <NumberInput id="period" unit="s" integer value={String(v.presence_code_period_s)} onChange={(e) => set("presence_code_period_s", Number(e.target.value.replace(/\D/g, "")) || 0)} />
              </Field>
              <Button asChild variant="secondary" className="sm:w-fit">
                <Link href="/kiosk" target="_blank"><MonitorSmartphone /> Open entrance screen</Link>
              </Button>
            </div>
          </div>
          {networks}
          {explainer}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="rounded-t-lg border-b border-border bg-band pb-3 sm:pb-3 pt-3 sm:pt-3"><div><CardTitle>Inspection</CardTitle><CardDescription>When a measurement turns amber.</CardDescription></div></CardHeader>
        <CardContent>
          <Field label="Warn when within this share of the tolerance band from a limit" htmlFor="warn" hint="0.10 = amber within 10% of the band width of either limit." className="sm:max-w-xs">
            <NumberInput id="warn" value={String(v.inspection_warn_fraction)} onChange={(e) => set("inspection_warn_fraction", Number(e.target.value) || 0)} />
          </Field>
        </CardContent>
      </Card>

      <Card id="traveler" className="scroll-mt-20">
        <CardHeader className="rounded-t-lg border-b border-border bg-band pb-3 sm:pb-3 pt-3 sm:pt-3"><div><CardTitle>Traveler</CardTitle><CardDescription>QR traveler that follows each work order from receiving to shipping.</CardDescription></div></CardHeader>
        <CardContent className="divide-y divide-border">
          {(
            [
              ["traveler_enabled", "Turn on the traveler", "People can open a work order's traveler and confirm steps. While off, nothing can be recorded."],
              ["traveler_require_clock_in", "Must be clocked in to confirm", "Only people who are clocked in can confirm a step."],
              ["traveler_require_heat_lot", "Heat / lot required when receiving", "Material can't be received without a heat or lot number."],
              ["traveler_require_carrier", "Carrier and tracking required when shipping", "A shipment can't be confirmed without them."],
            ] as const
          ).map(([key, label, help]) => (
            <div key={key} className="flex items-start justify-between gap-4 py-3 first:pt-0 last:pb-0">
              <div>
                <label htmlFor={`set-${key}`} className="text-sm font-medium">{label}</label>
                <p className="mt-0.5 text-sm text-muted">{help}</p>
              </div>
              <Switch id={`set-${key}`} checked={v[key]} disabled={key !== "traveler_enabled" && !v.traveler_enabled} onCheckedChange={(c) => set(key, c)} />
            </div>
          ))}
          <div className="pt-3">
            <Field label="Printed QR size" htmlFor="set-qr-size" hint="Width of the QR on the traveler sheet and stickers. 1.5 in reads well from a phone at arm's length." className="sm:max-w-xs">
              <NumberInput id="set-qr-size" unit="in" value={String(v.traveler_qr_size_in)} onChange={(e) => set("traveler_qr_size_in", Number(e.target.value) || 0)} />
            </Field>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="rounded-t-lg border-b border-border bg-band pb-3 sm:pb-3 pt-3 sm:pt-3"><div><CardTitle>Departments</CardTitle><CardDescription>Turn off modules your shop does not use.</CardDescription></div></CardHeader>
        <CardContent className="divide-y divide-border">
          {v.departments.map((d, i) => (
            <div key={d.key} className="flex min-h-12 items-center justify-between">
              <label htmlFor={`dept-${d.key}`} className="text-sm font-medium">{d.name}</label>
              <Switch
                id={`dept-${d.key}`}
                checked={d.enabled}
                onCheckedChange={(c) => set("departments", v.departments.map((x, j) => (j === i ? { ...x, enabled: c } : x)))}
              />
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="sticky bottom-[calc(var(--sl-tabbar-h)+12px)] flex justify-end lg:bottom-4">
        <Button type="submit" size="lg" loading={pending} className="shadow-pop">Save settings</Button>
      </div>
    </form>
  );
}
