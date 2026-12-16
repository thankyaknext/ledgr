import { requireSession } from "@/lib/auth/session";
import { atLeast } from "@/lib/auth/roles";
import { Settings } from "lucide-react";
import { PageHeader } from "@/components/workspace/page-header";
import { SettingsForm } from "@/features/admin/components/settings-form";
import { AntiFraudExplainer } from "@/features/admin/components/anti-fraud-explainer";
import { TrustedNetworks } from "@/features/admin/components/trusted-networks";
import { clientIp } from "@/lib/server/request";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const ctx = await requireSession("admin");
  const { data: departments } = await ctx.supabase.from("departments").select("key, name, enabled").eq("organization_id", ctx.org.id).neq("key", "shipping").order("sort_order");
  const s = ctx.settings;
  return (
    <div>
      <PageHeader icon={Settings} tone="gray" title="Settings" description="Organization-wide settings. Changes apply immediately." />
      <SettingsForm
        isOwner={atLeast(ctx.role, "owner")}
        explainer={<AntiFraudExplainer />}
        networks={<TrustedNetworks networks={(s.trusted_networks ?? []).map(String)} currentIp={await clientIp()} />}
        initial={{
          orgName: ctx.org.name,
          timezone: s.timezone,
          week_starts_on: s.week_starts_on,
          geofence_mode: s.geofence_mode,
          max_accuracy_m: Number(s.max_accuracy_m),
          open_entry_limit_hours: s.open_entry_limit_hours,
          presence_code_enabled: s.presence_code_enabled,
          presence_code_period_s: s.presence_code_period_s,
          inspection_warn_fraction: Number(s.inspection_warn_fraction),
          traveler_enabled: s.traveler_enabled,
          traveler_require_clock_in: s.traveler_require_clock_in,
          traveler_require_heat_lot: s.traveler_require_heat_lot,
          traveler_require_carrier: s.traveler_require_carrier,
          traveler_qr_size_in: Number(s.traveler_qr_size_in),
          departments: departments ?? [],
        }}
      />
    </div>
  );
}
