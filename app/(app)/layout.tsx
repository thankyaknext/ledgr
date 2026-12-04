import { requireSession } from "@/lib/auth/session";
import { AppShell } from "@/components/shell/app-shell";
import { atLeast } from "@/lib/auth/roles";
import { CHECKLIST_ONLY } from "@/lib/features";
import { PrivacyNotice } from "@/features/time-clock/components/privacy-notice";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const ctx = await requireSession();
  let reviewCount = 0;
  if (atLeast(ctx.role, "supervisor") && !CHECKLIST_ONLY) {
    const { count } = await ctx.supabase
      .from("time_entries")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", ctx.org.id)
      .eq("status", "needs_review");
    reviewCount = count ?? 0;
  }
  const deptKeys = ctx.departments.map((d) => d.key).filter((k) => ctx.myDepartments.includes(k));
  return (
    <AppShell
      orgName={ctx.org.name}
      userName={ctx.profile.full_name}
      email={ctx.email}
      role={ctx.role}
      departmentKeys={deptKeys}
      reviewCount={reviewCount}
    >
      {children}
      {!ctx.profile.privacy_ack_at ? <PrivacyNotice /> : null}
    </AppShell>
  );
}
