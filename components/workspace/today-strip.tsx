import Link from "next/link";
import { CalendarDays, UserCheck, ClipboardCheck, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import type { TodaySummary } from "@/features/workspace/today";

function Item({ href, children, className }: { href?: string; children: React.ReactNode; className?: string }) {
  const cls = cn("inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-[13px] text-muted transition-colors duration-150 [&_svg]:size-3.5", href && "hover:bg-hover hover:text-text", className);
  return href ? <Link href={href} className={cls}>{children}</Link> : <span className={cls}>{children}</span>;
}

/** One calm line under the top bar: date, clocked in, lathes checked, open problems. */
export function TodayStrip({ s, tz }: { s: TodaySummary; tz: string }) {
  const since = s.myClockInAt
    ? new Intl.DateTimeFormat("en-CA", { hour: "numeric", minute: "2-digit", timeZone: tz }).format(new Date(s.myClockInAt))
    : null;
  return (
    <div aria-label="Today" role="region" className="border-b border-border bg-band">
      <div className="edge-fade mx-auto flex w-full max-w-[var(--ws-content-w)] items-center gap-1 overflow-x-auto px-2 py-1 scrollbar-thin sm:[mask-image:none] lg:px-6">
        <Item className="font-medium text-text"><CalendarDays aria-hidden /> {s.dateLabel}</Item>
        <span aria-hidden className="text-border-strong">·</span>
        {s.clockedInCount !== null ? (
          <Item href="/team"><UserCheck aria-hidden /> <span className="tabular">{s.clockedInCount}</span> clocked in</Item>
        ) : (
          <Item href="/clock"><UserCheck aria-hidden /> {since ? `You're in since ${since}` : "You're clocked out"}</Item>
        )}
        {s.lathes ? (
          <>
            <span aria-hidden className="text-border-strong">·</span>
            <Item href="/turning/checklist"><ClipboardCheck aria-hidden /> <span className="tabular">{s.lathes.checked}/{s.lathes.available}</span> lathes checked</Item>
            <span aria-hidden className="text-border-strong">·</span>
            <Item href="/turning/checklist" className={s.lathes.problems ? "text-chip-red-fg" : undefined}>
              <TriangleAlert aria-hidden /> <span className="tabular">{s.lathes.problems}</span> open problem{s.lathes.problems === 1 ? "" : "s"}
            </Item>
          </>
        ) : null}
      </div>
    </div>
  );
}
