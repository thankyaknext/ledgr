import { ShieldCheck, ShieldAlert, LayoutList, KanbanSquare, MessageSquareText, Flag } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { PageHeader } from "@/components/workspace/page-header";
import { ViewTabs } from "@/components/workspace/view-tabs";
import { BoardView, BoardCard } from "@/components/workspace/board-view";
import { SectionHeading } from "@/components/workspace/section";
import { Chip, PersonChip } from "@/components/workspace/chip";
import { FLAG_TONE, TIME_STATUS } from "@/lib/chips";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { entryMinutes, formatMinutes } from "@/lib/time/duration";
import { FLAG_LABELS } from "@/features/time-clock/schema";
import { ReviewActions, RequestDecision } from "@/features/time-clock/components/review-actions";

export const metadata = { title: "Time review" };
export const dynamic = "force-dynamic";

function Evidence({ label, lat, lng, acc, dist, ua, ip, via }: { label: string; lat: number | null; lng: number | null; acc: number | null; dist: number | null; ua: string | null; ip: unknown; via?: string | null }) {
  if (lat === null || lng === null) return null;
  return (
    <div className="min-w-0 text-xs text-muted">
      <div className="font-medium text-text">{label}{via === "shop_network" ? <span className="ml-1.5 font-normal text-accent">· verified by shop network</span> : null}</div>
      <div className="tabular">
        {lat.toFixed(6)}, {lng.toFixed(6)} · ±{acc !== null ? Math.round(Number(acc)) : "?"} m · {dist !== null ? Math.round(Number(dist)) : "?"} m from site
      </div>
      <div className="truncate" title={ua ?? ""}>{ua ?? "Unknown device"}</div>
      {ip ? <div className="tabular">IP {String(ip)}</div> : null}
      <a className="inline-flex min-h-9 items-center text-accent hover:underline" href={`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`} target="_blank" rel="noreferrer">
        View on map
      </a>
    </div>
  );
}

export default async function ReviewPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const ctx = await requireSession("supervisor");
  const view = (await searchParams).view === "board" ? "board" : "list";
  await ctx.supabase.rpc("flag_stale_time_entries", { p_org: ctx.org.id });
  const tz = ctx.settings.timezone;
  const since = new Date(Date.now() - 14 * 86_400_000).toISOString();
  const [{ data: flagged }, { data: requests }, { data: resolved }] = await Promise.all([
    ctx.supabase
      .from("time_entries")
      .select("*, profiles:profiles!time_entries_user_id_fkey(full_name, email), sites:sites!time_entries_organization_id_site_id_fkey(name)")
      .eq("organization_id", ctx.org.id)
      .eq("status", "needs_review")
      .order("clock_in_at", { ascending: false })
      .limit(100),
    ctx.supabase
      .from("time_correction_requests")
      .select("*, profiles:profiles!time_correction_requests_user_id_fkey(full_name, email)")
      .eq("organization_id", ctx.org.id)
      .eq("status", "pending")
      .order("created_at"),
    // Board view only: entries reviewed or corrected in the last two weeks (read-only).
    view === "board"
      ? ctx.supabase
          .from("time_entries")
          .select("id, status, clock_in_at, clock_out_at, flags, reviewed_at, corrected_at, review_note, correction_reason, profiles:profiles!time_entries_user_id_fkey(full_name, email)")
          .eq("organization_id", ctx.org.id)
          .in("status", ["closed", "corrected"])
          .or(`reviewed_at.gte.${since},corrected_at.gte.${since}`)
          .order("clock_in_at", { ascending: false })
          .limit(60)
      : Promise.resolve({ data: [] as never[] }),
  ]);
  const fmt = new Intl.DateTimeFormat("en-CA", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: tz });
  const entries = flagged ?? [];
  const reqs = requests ?? [];

  return (
    <div>
      <PageHeader
        icon={ShieldAlert}
        tone="yellow"
        title="Time review"
        description="Flagged clock entries and correction requests. Flags are hints, not verdicts: check the evidence, then mark reviewed or correct."
        actions={
          <Button asChild variant="secondary">
            <a href="/api/export/timesheets">Export timesheets</a>
          </Button>
        }
      />
      <ViewTabs
        label="Views"
        active={view}
        items={[
          { key: "list", label: "Queue", href: "/review", icon: LayoutList },
          { key: "board", label: "Board", href: "/review?view=board", icon: KanbanSquare },
        ]}
      />

      {view === "board" ? (
        <BoardView
          label="Time entries by review status"
          columns={[
            {
              key: "requests",
              title: "Correction requests",
              tone: "purple",
              cards: reqs.map((r) => (
                <BoardCard key={r.id} href="/review" title={<PersonChip name={r.profiles?.full_name} email={r.profiles?.email} />} meta={<>{fmt.format(new Date(r.requested_clock_in))}{r.time_entry_id ? " · fix existing entry" : " · missed punch"}</>}>
                  <p className="mt-1 line-clamp-2 text-sm text-muted">“{r.reason}”</p>
                </BoardCard>
              )),
            },
            {
              key: "needs_review",
              title: TIME_STATUS.needs_review.label,
              tone: TIME_STATUS.needs_review.tone,
              cards: entries.map((e) => (
                <BoardCard key={e.id} href="/review" title={<PersonChip name={e.profiles?.full_name} email={e.profiles?.email} />} chips={e.flags.map((f) => <Chip key={f} size="sm" tone={FLAG_TONE}>{FLAG_LABELS[f]?.label ?? f}</Chip>)} meta={<>{fmt.format(new Date(e.clock_in_at))} · {formatMinutes(entryMinutes(e))}</>} />
              )),
            },
            ...(["corrected", "closed"] as const).map((st) => ({
              key: st,
              title: st === "closed" ? "Reviewed" : TIME_STATUS[st].label,
              tone: TIME_STATUS[st].tone === "gray" ? ("green" as const) : TIME_STATUS[st].tone,
              cards: (resolved ?? []).filter((e) => e.status === st).map((e) => (
                <BoardCard key={e.id} title={<PersonChip name={e.profiles?.full_name} email={e.profiles?.email} />} chips={e.flags.map((f) => <Chip key={f} size="sm" tone="gray">{FLAG_LABELS[f]?.label ?? f}</Chip>)} meta={<>{fmt.format(new Date(e.clock_in_at))} · {formatMinutes(entryMinutes(e))}</>}>
                  {e.review_note || e.correction_reason ? <p className="mt-1 line-clamp-2 text-sm text-muted">{e.correction_reason ?? e.review_note}</p> : null}
                </BoardCard>
              )),
            })),
          ]}
        />
      ) : (
      <>
      <section aria-labelledby="req-h" className="mb-10">
        <SectionHeading id="req-h" title="Correction requests" icon={MessageSquareText} count={reqs.length} />
        {reqs.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border-strong px-4 py-5 text-center text-sm text-muted">No pending requests.</p>
        ) : (
          <ul className="space-y-2">
            {reqs.map((r) => (
              <li key={r.id}>
                <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 text-sm">
                    <div className="font-medium"><PersonChip name={r.profiles?.full_name} email={r.profiles?.email} /></div>
                    <div className="text-muted">
                      {fmt.format(new Date(r.requested_clock_in))} → {r.requested_clock_out ? fmt.format(new Date(r.requested_clock_out)) : "open"}
                      {r.time_entry_id ? " · fix existing entry" : " · missed punch"}
                    </div>
                    <div className="mt-1">“{r.reason}”</div>
                  </div>
                  <RequestDecision requestId={r.id} isOwn={r.user_id === ctx.userId} />
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="flag-h">
        <SectionHeading id="flag-h" title="Flagged entries" icon={Flag} count={entries.length} />
        {entries.length === 0 ? (
          <EmptyState icon={ShieldCheck} title="Nothing to review" description="New flagged entries appear here automatically." />
        ) : (
          <ul className="space-y-3">
            {entries.map((e) => (
              <li key={e.id}>
                <Card className="p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="font-medium"><PersonChip name={e.profiles?.full_name} email={e.profiles?.email} /></div>
                      <div className="text-sm text-muted">
                        {fmt.format(new Date(e.clock_in_at))} → {e.clock_out_at ? fmt.format(new Date(e.clock_out_at)) : "still open"} · {formatMinutes(entryMinutes(e))}
                        {e.sites?.name ? ` · ${e.sites.name}` : ""}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {e.flags.map((f) => (
                          <Chip key={f} tone={FLAG_TONE} dot size="sm" title={FLAG_LABELS[f]?.detail}>{FLAG_LABELS[f]?.label ?? f}</Chip>
                        ))}
                      </div>
                    </div>
                    <ReviewActions
                      entryId={e.id}
                      timezone={tz}
                      clockIn={e.clock_in_at}
                      clockOut={e.clock_out_at}
                      isOwn={e.user_id === ctx.userId}
                    />
                  </div>
                  <div className="mt-3 grid gap-3 border-t border-border pt-3 sm:grid-cols-2">
                    <Evidence label="Clock in" lat={e.in_lat} lng={e.in_lng} acc={e.in_accuracy_m} dist={e.in_distance_m} ua={e.in_user_agent} ip={e.in_ip} via={e.in_verified_by} />
                    <Evidence label="Clock out" lat={e.out_lat} lng={e.out_lng} acc={e.out_accuracy_m} dist={e.out_distance_m} ua={e.out_user_agent} ip={e.out_ip} via={e.out_verified_by} />
                  </div>
                  <ul className="mt-2 space-y-0.5 text-xs text-muted">
                    {e.flags.map((f) => (FLAG_LABELS[f] ? <li key={f}>• {FLAG_LABELS[f]!.detail}</li> : null))}
                  </ul>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
      </>
      )}
    </div>
  );
}
