import { UserCheck } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableWrap, TD, TH, THead, TR } from "@/components/ui/table";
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
  return (
    <div>
      <PageHeader title="Who's in" description={`${rows.length} ${rows.length === 1 ? "person is" : "people are"} clocked in right now.`} />
      {rows.length === 0 ? (
        <EmptyState icon={UserCheck} title="Nobody is clocked in" description="People appear here as soon as they clock in." />
      ) : (
        <TableWrap>
          <Table>
            <THead>
              <tr><TH>Person</TH><TH>Since</TH><TH className="text-right">On the clock</TH><TH>Site</TH><TH>Status</TH></tr>
            </THead>
            <tbody>
              {rows.map((r) => (
                <TR key={r.id}>
                  <TD>
                    <div className="flex items-center gap-2.5">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-2 text-xs font-semibold text-muted">
                        {initials(r.profiles?.full_name, r.profiles?.email)}
                      </span>
                      <span className="font-medium">{r.profiles?.full_name || r.profiles?.email}</span>
                    </div>
                  </TD>
                  <TD className="tabular">{timeFmt.format(new Date(r.clock_in_at))}</TD>
                  <TD className="text-right tabular">{formatMinutes(entryMinutes(r))}</TD>
                  <TD>{r.sites?.name ?? "—"}</TD>
                  <TD><TimeStatusBadge status={r.status} /></TD>
                </TR>
              ))}
            </tbody>
          </Table>
        </TableWrap>
      )}
    </div>
  );
}
