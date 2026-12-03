"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Wifi, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { trustNetwork, trustThisConnection, untrustNetwork } from "../network-actions";

/** Does the current address fall inside a trusted network? (display only; the database decides) */
function covers(network: string, ip: string | null): boolean {
  if (!ip) return false;
  const [base, lenStr] = network.split("/");
  const len = Number(lenStr);
  if (!base) return false;
  if (ip.includes(".") && base.includes(".")) {
    const toInt = (a: string) => a.split(".").reduce((n, o) => (n << 8) + Number(o), 0) >>> 0;
    const mask = len === 0 ? 0 : (~0 << (32 - len)) >>> 0;
    return (toInt(ip) & mask) === (toInt(base) & mask);
  }
  if (ip.includes(":") && base.includes(":")) {
    const expand = (a: string) => {
      const [h, t] = a.split("::");
      const head = h ? h.split(":") : [];
      const tail = t !== undefined && t !== "" ? t.split(":") : [];
      const mid = Array(8 - head.length - tail.length).fill("0");
      return [...head, ...(a.includes("::") ? mid : []), ...tail].map((x) => parseInt(x || "0", 16));
    };
    const a = expand(ip);
    const b = expand(base);
    for (let i = 0; i < 8; i++) {
      const bits = Math.max(0, Math.min(16, len - i * 16));
      if (bits === 0) break;
      const m = (0xffff << (16 - bits)) & 0xffff;
      if ((a[i]! & m) !== (b[i]! & m)) return false;
    }
    return true;
  }
  return false;
}

export function TrustedNetworks({ networks, currentIp }: { networks: string[]; currentIp: string | null }) {
  const router = useRouter();
  const [manual, setManual] = React.useState("");
  const [pending, start] = React.useTransition();
  const trusted = networks.some((n) => covers(n, currentIp));
  const run = (fn: () => Promise<{ ok: boolean; message?: string; error?: string }>, after?: () => void) =>
    start(async () => {
      const res = await fn();
      if (res.ok) {
        toast.success(res.message ?? "Saved");
        after?.();
        router.refresh();
      } else toast.error(res.error ?? "Could not save.");
    });

  return (
    <div className="rounded-md border border-border p-4">
      <div className="flex items-start gap-3">
        <Wifi className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium">Trusted shop internet connection</div>
          <p className="mt-0.5 text-sm text-muted">
            Computers have no GPS, and phones inside steel buildings often can&apos;t get a precise fix. Punches made on the
            shop&apos;s own internet connection are accepted when GPS is too weak, as long as the rough location could be the
            shop. Workers need to be on the shop Wi-Fi, not mobile data. Each entry records whether it was verified by GPS or
            by the shop network.
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-md bg-surface px-3 py-2.5 text-sm">
            <span className="text-muted">This connection:</span>
            <span className="font-medium tabular">{currentIp ?? "unknown"}</span>
            {currentIp ? trusted ? <Badge tone="success">Trusted</Badge> : <Badge>Not trusted</Badge> : null}
            {currentIp && !trusted ? (
              <Button type="button" size="sm" className="ml-auto" loading={pending} onClick={() => run(trustThisConnection)}>
                Trust this connection
              </Button>
            ) : null}
          </div>
          <p className="mt-1.5 text-xs text-muted">Do this from a device on the shop Wi-Fi. If your internet provider changes the shop&apos;s address, do it again.</p>

          {networks.length ? (
            <ul className="mt-3 flex flex-wrap gap-1.5" aria-label="Trusted networks">
              {networks.map((n) => (
                <li key={n} className="flex items-center gap-1 rounded-md border border-border py-1 pl-2.5 pr-1 text-sm tabular">
                  {n}
                  <button type="button" className="flex size-8 items-center justify-center rounded-sm text-muted hover:bg-surface-2 hover:text-danger" aria-label={`Remove ${n}`} disabled={pending} onClick={() => run(() => untrustNetwork(n))}>
                    <X className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          <div className="mt-3 flex gap-2">
            <label htmlFor="net-manual" className="sr-only">Add an address or range</label>
            <Input id="net-manual" value={manual} onChange={(e) => setManual(e.target.value)} placeholder="Add address, e.g. 203.0.113.7" className="max-w-xs" />
            <Button type="button" variant="secondary" disabled={!manual.trim() || pending} onClick={() => run(() => trustNetwork(manual), () => setManual(""))}>
              <Plus /> Add
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
