import { UserCheck, MapPin, LogIn } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { PageHeader } from "@/components/workspace/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { GalleryView } from "@/components/workspace/gallery-view";
import { CalcFooter } from "@/components/workspace/section";
import { entryMinutes, formatMinutes } from "@/lib/time/duration";
import { TimeStatusBadge } from "@/features/time-clock/components/status-badge";
import { initials } from "@/lib/utils";

export const metadata = { title: "Who's in" };
export const dynamic = "force-dynamic";

export default async function TeamPage() {
  const ctx = await requireSession("supervisor");
  await ctx.supabase.rpc("flag_stale_time_entries", { p_org: ctx.org.id });
  const { data } = await ctx.supabase
    .from("time_entries")
    .select("id, user_id, clock_in_at, clock_out_at, status, in_distance_m, in_accuracy_m, profiles:profiles!time_entries_user_id_fkey(full_name, email), sites:sites!time_entries_organization_id_site_id_fkey(name)")
    .eq("organization_id", ctx.org.id)
    .is("clock_out_at", null)
    .order("clock_in_at");
  const rows = data ?? [];
  const timeFmt = new Intl.DateTimeFormat("en-CA", { weekday: "short", hour: "numeric", minute: "2-digit", timeZone: ctx.settings.timezone });
  const bySite = new Map<string, number>();
  for (const r of rows) bySite.set(r.sites?.name ?? "No site", (bySite.get(r.sites?.name ?? "No site") ?? 0) + 1);
  return (
    <div>
      <PageHeader icon={UserCheck} title="Who's in" description={`${rows.length} ${rows.length === 1 ? "person is" : "people are"} clocked in right now.`} />
      {rows.length === 0 ? (
        <EmptyState icon={UserCheck} title="Nobody is clocked in" description="People appear here as soon as they clock in." />
      ) : (
        <>
          <GalleryView label="People clocked in">
            {rows.map((r) => (
              <li key={r.id} className="rounded-lg border border-border bg-canvas p-4 transition-shadow duration-150 hover:shadow-lift">
                <div className="flex items-center gap-3">
                  <span aria-hidden className="flex size-11 shrink-0 items-center justify-center rounded-full border border-chip-teal-bd bg-chip-teal-bg text-sm font-semibold text-chip-teal-fg">
                    {initials(r.profiles?.full_name, r.profiles?.email)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{r.profiles?.full_name || r.profiles?.email}</div>
                    <div className="text-2xl font-semibold tabular leading-tight">{formatMinutes(entryMinutes(r))}</div>
                  </div>
                  <TimeStatusBadge status={r.status} />
                </div>
                <dl className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-border pt-3 text-sm text-muted">
                  <div className="flex items-center gap-1.5"><dt><LogIn className="size-3.5" aria-label="Since" /></dt><dd className="tabular">{timeFmt.format(new Date(r.clock_in_at))}</dd></div>
                  <div className="flex items-center gap-1.5"><dt><MapPin className="size-3.5" aria-label="Site" /></dt><dd>{r.sites?.name ?? "—"}</dd></div>
                </dl>
              </li>
            ))}
          </GalleryView>
          <CalcFooter items={[{ label: "Count", value: rows.length }, ...[...bySite.entries()].map(([k, v]) => ({ label: k, value: v }))]} />
        </>
      )}
    </div>
  );
}
