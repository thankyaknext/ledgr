"use client";
import * as React from "react";
import QRCode from "qrcode";
import { fetchPresenceCode } from "../kiosk-actions";

export function KioskDisplay({ orgName, enabled, origin }: { orgName: string; enabled: boolean; origin: string }) {
  const [code, setCode] = React.useState<{ code: string; expiresAt: number; period: number } | null>(null);
  const [now, setNow] = React.useState(() => Date.now());
  const [qr, setQr] = React.useState<string | null>(null);
  const [offline, setOffline] = React.useState(false);

  const refresh = React.useCallback(async () => {
    try {
      const c = await fetchPresenceCode();
      if (c) {
        setCode({ code: c.code, expiresAt: Date.now() + c.expiresIn * 1000, period: c.period });
        setOffline(false);
        setQr(await QRCode.toDataURL(`${origin}/clock?code=${c.code}`, { margin: 1, width: 360, color: { dark: "#1f1e1c", light: "#ffffff" } }));
      }
    } catch {
      setOffline(true);
    }
  }, [origin]);

  React.useEffect(() => {
    void refresh();
  }, [refresh]);
  React.useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  React.useEffect(() => {
    if (code && now >= code.expiresAt) void refresh();
  }, [now, code, refresh]);
  // Wake lock keeps a tablet screen on, where supported.
  React.useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => undefined);
    return () => void lock?.release();
  }, []);

  const remaining = code ? Math.max(0, Math.ceil((code.expiresAt - now) / 1000)) : 0;
  const pct = code ? (remaining / code.period) * 100 : 0;

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-8 bg-canvas p-8 text-center">
      <div>
        <div className="text-sm font-medium uppercase tracking-wide text-muted">{orgName}</div>
        <h1 className="mt-1 text-2xl font-semibold">Clock-in code</h1>
      </div>
      {!enabled ? (
        <p className="max-w-md text-muted">The entrance code is turned off. An admin can turn it on in Settings → Clock-in verification. Workers do not need a code right now.</p>
      ) : (
        <>
          <div className="font-mono text-[clamp(64px,14vw,160px)] font-semibold leading-none tracking-[0.12em] tabular" aria-live="polite">
            {code ? `${code.code.slice(0, 3)} ${code.code.slice(3)}` : "··· ···"}
          </div>
          <div className="w-full max-w-md">
            <div className="h-2 overflow-hidden rounded-full bg-surface-2">
              <div className="h-full bg-accent transition-[width] duration-200" style={{ width: `${pct}%` }} />
            </div>
            <div className="mt-2 text-sm text-muted">Changes in {remaining}s{offline ? " · reconnecting…" : ""}</div>
          </div>
          {qr ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qr} alt="QR code that opens the clock page with today's code filled in" className="size-56 rounded-lg border border-border" />
          ) : null}
          <p className="max-w-md text-sm text-muted">Scan with your phone camera, or open ShopLedger → Clock and type the code.</p>
        </>
      )}
    </div>
  );
}
