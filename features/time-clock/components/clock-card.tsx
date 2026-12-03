"use client";
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { LogIn, LogOut, MapPin, ShieldCheck, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormAlert } from "@/components/ui/form-alert";
import { Input } from "@/components/ui/input";
import { cn, newIdempotencyKey } from "@/lib/utils";
import { formatMinutes } from "@/lib/time/duration";
import { getDeviceId, useLocate } from "../geolocation";
import { punch } from "../actions";
import type { PunchResult } from "../schema";

export interface ClockCardProps {
  openEntry: { id: string; clockInAt: string; siteName: string | null; flagged: boolean } | null;
  maxAccuracyM: number;
  presenceCodeEnabled: boolean;
  timezone: string;
  hasSites: boolean;
  todayMinutesClosed: number;
  compact?: boolean;
}

function useNow(intervalMs = 30_000) {
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

function PermissionHelp() {
  return (
    <details className="mt-2 rounded-md border border-border bg-canvas px-3 py-2 text-sm text-text">
      <summary className="cursor-pointer py-1 font-medium">How to turn location back on</summary>
      <div className="mt-2 space-y-3 pb-1">
        <div>
          <div className="font-medium">iPhone / iPad (Safari or home-screen app)</div>
          <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-muted">
            <li>Open <strong>Settings</strong> → <strong>Privacy &amp; Security</strong> → <strong>Location Services</strong> and make sure it is on.</li>
            <li>Scroll to <strong>Safari Websites</strong> and choose <strong>While Using the App</strong> (or <strong>Ask Next Time</strong>).</li>
            <li>In Safari, tap <strong>aA</strong> in the address bar → <strong>Website Settings</strong> → <strong>Location</strong> → <strong>Allow</strong>.</li>
            <li>Come back here and tap the button again.</li>
          </ol>
        </div>
        <div>
          <div className="font-medium">Android (Chrome)</div>
          <ol className="mt-1 list-decimal space-y-0.5 pl-5 text-muted">
            <li>Swipe down from the top of the screen and make sure <strong>Location</strong> is on.</li>
            <li>In Chrome, tap the icon left of the web address → <strong>Permissions</strong> → <strong>Location</strong> → <strong>Allow</strong>.</li>
            <li>If it is not listed: Chrome menu ⋮ → <strong>Settings</strong> → <strong>Site settings</strong> → <strong>Location</strong>, remove this site from <em>Blocked</em>.</li>
            <li>Reload the page and try again.</li>
          </ol>
        </div>
      </div>
    </details>
  );
}

function isMobileDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
}

/** What to do when the reading is too imprecise, for the device in hand. */
function PrecisionHelp({ approximate }: { approximate: boolean }) {
  const [mobile, setMobile] = React.useState<boolean | null>(null);
  React.useEffect(() => setMobile(isMobileDevice()), []);
  if (mobile === null) return null;
  if (!mobile) {
    return (
      <div className="mt-2 rounded-md border border-border bg-canvas px-3 py-2.5 text-sm">
        <div className="font-medium">This computer has no GPS</div>
        <p className="mt-1 text-muted">
          Computers can only estimate their location from Wi-Fi, often hundreds of metres off. Clock in on your phone instead,
          or ask an admin to trust the shop&apos;s internet connection (Settings → Clock-in verification) so punches from the
          shop network are accepted.
        </p>
      </div>
    );
  }
  return (
    <details className="mt-2 rounded-md border border-border bg-canvas px-3 py-2 text-sm" open={approximate}>
      <summary className="cursor-pointer py-1 font-medium">{approximate ? "Turn on precise location" : "How to get a better reading"}</summary>
      <div className="mt-2 space-y-3 pb-1">
        <div>
          <div className="font-medium">iPhone / iPad</div>
          <p className="mt-0.5 text-muted">
            Settings → Privacy &amp; Security → Location Services → <strong>Safari Websites</strong> → turn on{" "}
            <strong>Precise Location</strong>.
          </p>
        </div>
        <div>
          <div className="font-medium">Android</div>
          <p className="mt-0.5 text-muted">
            Settings → Location → App location permissions → <strong>Chrome</strong> → turn on{" "}
            <strong>Use precise location</strong>.
          </p>
        </div>
        <p className="text-muted">
          Inside a steel building GPS is weak: step near a door or window, connect to the shop Wi-Fi, wait a few seconds, then
          try again.
        </p>
      </div>
    </details>
  );
}

export function ClockCard({ openEntry, maxAccuracyM, presenceCodeEnabled, hasSites, todayMinutesClosed, timezone, compact }: ClockCardProps) {
  const router = useRouter();
  const now = useNow();
  const { state, locate, reset } = useLocate({ targetAccuracyM: Math.min(20, maxAccuracyM) });
  const [submitting, setSubmitting] = React.useState(false);
  const [result, setResult] = React.useState<PunchResult | null>(null);
  const searchParams = useSearchParams();
  const [code, setCode] = React.useState(() => (/^\d{6}$/.test(searchParams.get("code") ?? "") ? searchParams.get("code")! : ""));
  const busy = state.status === "locating" || submitting;
  const clockedIn = Boolean(openEntry);
  const action: "in" | "out" = clockedIn ? "out" : "in";

  const runningMinutes = openEntry ? Math.max(0, Math.round((now - Date.parse(openEntry.clockInAt)) / 60_000)) : 0;
  const since = openEntry
    ? new Intl.DateTimeFormat("en-CA", { hour: "numeric", minute: "2-digit", timeZone: timezone }).format(new Date(openEntry.clockInAt))
    : null;

  async function onPunch() {
    if (busy) return;
    setResult(null);
    if (presenceCodeEnabled && !/^\d{6}$/.test(code)) {
      setResult({ ok: false, code: "presence_code", message: "Enter the 6-digit code shown on the shop entrance screen." });
      return;
    }
    const reading = await locate();
    if (!reading) return;
    setSubmitting(true);
    try {
      const res = await punch({
        action,
        reading,
        deviceId: getDeviceId(),
        presenceCode: presenceCodeEnabled ? code : undefined,
        idempotencyKey: newIdempotencyKey(),
      });
      setResult(res);
      if (res.ok) {
        toast.success(res.message, {
          description: res.flags && res.flags.length > 0 ? "Saved. Your supervisor will double-check this entry." : undefined,
        });
        setCode("");
        reset();
        router.refresh();
      }
    } catch {
      setResult({ ok: false, code: "network", message: "No connection. Check Wi-Fi or mobile data and try again." });
    } finally {
      setSubmitting(false);
    }
  }

  const label =
    state.status === "locating"
      ? state.accuracy !== null
        ? `Locating… ±${Math.round(state.accuracy)} m`
        : "Locating…"
      : submitting
        ? "Verifying…"
        : clockedIn
          ? "Clock out"
          : "Clock in";

  return (
    <section
      aria-labelledby="clock-heading"
      className={cn("rounded-lg border bg-canvas", clockedIn ? "border-success/30" : "border-border")}
    >
      <div className={cn("flex flex-col gap-4 p-4 sm:p-5", !compact && "sm:flex-row sm:items-center sm:justify-between")}>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className={cn("inline-block size-2.5 rounded-full", clockedIn ? "bg-success" : "bg-border-strong")}
              aria-hidden
            />
            <h2 id="clock-heading" className="text-sm font-medium text-muted">
              {clockedIn ? "Clocked in" : "Clocked out"}
            </h2>
          </div>
          {clockedIn ? (
            <>
              <p className="mt-1 text-3xl font-semibold tabular" aria-live="polite">{formatMinutes(runningMinutes)}</p>
              <p className="mt-0.5 text-sm text-muted">
                Since {since}
                {openEntry?.siteName ? ` at ${openEntry.siteName}` : ""}
                {openEntry?.flagged ? " · pending review" : ""}
              </p>
            </>
          ) : (
            <>
              <p className="mt-1 text-3xl font-semibold tabular">{formatMinutes(todayMinutesClosed)}</p>
              <p className="mt-0.5 text-sm text-muted">Worked today</p>
            </>
          )}
        </div>

        <div className={cn("flex w-full flex-col gap-2", !compact && "sm:w-72")}>
          {presenceCodeEnabled ? (
            <div>
              <label htmlFor="presence-code" className="mb-1 flex items-center gap-1.5 text-sm font-medium">
                <ShieldCheck className="size-4 text-accent" aria-hidden /> Code from entrance screen
              </label>
              <Input
                id="presence-code"
                inputMode="numeric"
                pattern="[0-9]*"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                className="h-12 text-center text-xl tracking-[0.4em] tabular"
              />
            </div>
          ) : null}
          <Button
            size="xl"
            variant={clockedIn ? "secondary" : "primary"}
            className={cn("w-full", clockedIn && "border-text/20")}
            onClick={onPunch}
            loading={busy}
            disabled={!hasSites}
            aria-describedby="clock-hint"
          >
            {!busy ? clockedIn ? <LogOut aria-hidden /> : <LogIn aria-hidden /> : null}
            {label}
          </Button>
          <p id="clock-hint" className="flex items-center justify-center gap-1 text-xs text-muted">
            <MapPin className="size-3" aria-hidden />
            {hasSites ? "Your location is checked once, only when you tap." : "No work site is set up yet. Ask an admin."}
          </p>
        </div>
      </div>

      {state.status === "error" ? (
        <div className="border-t border-border px-4 py-3 sm:px-5">
          <FormAlert tone="warning" title={state.error.code === "denied" ? "Location is blocked" : "Location problem"}>
            {state.error.message}
          </FormAlert>
          {state.error.code === "denied" ? <PermissionHelp /> : null}
        </div>
      ) : null}

      {result && !result.ok ? (
        <div className="border-t border-border px-4 py-3 sm:px-5">
          <FormAlert tone={result.code === "outside" || result.code === "poor_accuracy" ? "warning" : "error"}>
            {result.message}
            {typeof result.accuracy_m === "number" && result.code === "outside" ? (
              <span className="mt-1 flex items-center gap-1 text-xs text-muted">
                <Smartphone className="size-3" aria-hidden /> Reported accuracy ±{Math.round(result.accuracy_m)} m
              </span>
            ) : null}
          </FormAlert>
          {result.code === "poor_accuracy" ? <PrecisionHelp approximate={Boolean(result.approximate)} /> : null}
        </div>
      ) : null}
    </section>
  );
}
