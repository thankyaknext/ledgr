"use client";
import * as React from "react";
import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from "recharts";

export interface TrendPoint {
  label: string;
  at: string;
  piece: number;
  measured: number;
  result: "pass" | "warn" | "fail";
  by: string;
}

const COLOR = { line: "var(--sl-accent)", pass: "var(--sl-accent)", warn: "var(--sl-warning)", fail: "var(--sl-danger)" };
const RESULT_LABEL = { pass: "In tolerance", warn: "Near limit", fail: "Out of tolerance" };

function Dot(props: { cx?: number; cy?: number; payload?: TrendPoint }) {
  const { cx, cy, payload } = props;
  if (cx === undefined || cy === undefined || !payload) return null;
  const c = COLOR[payload.result];
  // 8px marker with a 2px surface ring so it reads over the line and band.
  return <circle cx={cx} cy={cy} r={payload.result === "pass" ? 4 : 5} fill={c} stroke="var(--sl-canvas)" strokeWidth={2} />;
}

function Tip({ active, payload }: TooltipContentProps<number, string>) {
  if (!active || !payload?.length) return null;
  const p = payload[0]!.payload as TrendPoint;
  return (
    <div className="rounded-md border border-border bg-canvas px-3 py-2 text-xs shadow-pop">
      <div className="font-medium text-text tabular">{p.measured.toFixed(4)} in</div>
      <div className="mt-0.5 flex items-center gap-1.5 text-muted">
        <span className="inline-block size-2 rounded-full" style={{ background: COLOR[p.result] }} aria-hidden />
        {RESULT_LABEL[p.result]}
      </div>
      <div className="mt-0.5 text-muted">Piece {p.piece} · {p.label} · {p.by}</div>
    </div>
  );
}

export function TrendChart({ points, lower, upper, nominal, title }: { points: TrendPoint[]; lower: number; upper: number; nominal: number; title: string }) {
  const band = upper - lower;
  const values = points.map((p) => p.measured);
  const min = Math.min(lower - band * 0.25, ...values);
  const max = Math.max(upper + band * 0.25, ...values);
  return (
    <figure>
      <figcaption className="sr-only">{title}: {points.length} measurements between {lower.toFixed(4)} and {upper.toFixed(4)} inches.</figcaption>
      <div className="h-72 w-full sm:h-80" role="img" aria-label={`${title} trend chart`}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={points} margin={{ top: 12, right: 36, bottom: 4, left: 0 }}>
            <CartesianGrid stroke="var(--sl-border)" strokeDasharray="0" vertical={false} />
            <ReferenceArea y1={lower} y2={upper} fill="var(--sl-accent-soft)" fillOpacity={0.7} stroke="none" ifOverflow="extendDomain" />
            <ReferenceLine y={upper} stroke="var(--sl-text-muted)" strokeDasharray="4 4" strokeWidth={1} label={{ value: "USL", position: "right", fill: "var(--sl-text-muted)", fontSize: 11 }} />
            <ReferenceLine y={lower} stroke="var(--sl-text-muted)" strokeDasharray="4 4" strokeWidth={1} label={{ value: "LSL", position: "right", fill: "var(--sl-text-muted)", fontSize: 11 }} />
            {nominal !== upper && nominal !== lower ? (
              <ReferenceLine y={nominal} stroke="var(--sl-border-strong)" strokeWidth={1} label={{ value: "Nom", position: "right", fill: "var(--sl-text-muted)", fontSize: 11 }} />
            ) : null}
            <XAxis dataKey="label" tick={{ fill: "var(--sl-text-muted)", fontSize: 11 }} tickLine={false} axisLine={{ stroke: "var(--sl-border)" }} minTickGap={24} />
            <YAxis domain={[min, max]} tickFormatter={(v: number) => v.toFixed(4)} tick={{ fill: "var(--sl-text-muted)", fontSize: 11 }} tickLine={false} axisLine={false} width={64} />
            <Tooltip content={(p) => <Tip {...(p as TooltipContentProps<number, string>)} />} cursor={{ stroke: "var(--sl-border-strong)", strokeWidth: 1 }} />
            <Line type="linear" dataKey="measured" stroke={COLOR.line} strokeWidth={2} dot={<Dot />} activeDot={{ r: 6, stroke: "var(--sl-canvas)", strokeWidth: 2 }} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-4 rounded-sm bg-accent-soft ring-1 ring-border-strong" aria-hidden /> Tolerance band {lower.toFixed(4)}–{upper.toFixed(4)} in</span>
        <span className="inline-flex items-center gap-1.5"><span className="inline-block size-2.5 rounded-full bg-warning" aria-hidden /> Near limit</span>
        <span className="inline-flex items-center gap-1.5"><span className="inline-block size-2.5 rounded-full bg-danger" aria-hidden /> Out of tolerance</span>
      </p>
    </figure>
  );
}
