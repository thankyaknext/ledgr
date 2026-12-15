import { requireSession } from "@/lib/auth/session";
import { assignableRoles, ROLE_LABEL } from "@/lib/auth/roles";
import { Users, UserRound, BadgeCheck, Shield, Building2, CircleDot } from "lucide-react";
import { PageHeader } from "@/components/workspace/page-header";
import { DataTable, Row, Cell, MoreCell, type Column } from "@/components/workspace/data-table";
import { CalcFooter } from "@/components/workspace/section";
import { Chip, StatusChip, TagChips } from "@/components/workspace/chip";
import { ROLE_TONE, departmentTone } from "@/lib/chips";
import { EditMemberButton, InviteUserButton } from "@/features/admin/components/user-forms";
import { cn, initials } from "@/lib/utils";

export const metadata = { title: "Users" };

export default async function UsersPage() {
  const ctx = await requireSession("admin");
  const [{ data: members }, { data: departments }] = await Promise.all([
    ctx.supabase
      .from("memberships")
      .select("id, role, job_title, active, invited_at, user_id, profiles(full_name, email), membership_departments(department)")
      .eq("organization_id", ctx.org.id)
      .order("active", { ascending: false })
      .order("role", { ascending: false }),
    ctx.supabase.from("departments").select("key, name").eq("organization_id", ctx.org.id).eq("enabled", true).order("sort_order"),
  ]);
  const depts = departments ?? [];
  const deptName = new Map(depts.map((d) => [d.key, d.name]));
  const roles = assignableRoles(ctx.role);
  const list = members ?? [];
  const columns: Column[] = [
    { key: "person", label: "Person", icon: UserRound },
    { key: "title", label: "Title", icon: BadgeCheck },
    { key: "role", label: "Role", icon: Shield },
    { key: "depts", label: "Departments", icon: Building2 },
    { key: "status", label: "Status", icon: CircleDot },
    { key: "edit", label: "Edit", srOnly: true, className: "w-0" },
    { key: "more", label: "More", srOnly: true, className: "w-0 p-0" },
  ];
  return (
    <div>
      <PageHeader
        icon={Users}
        tone="blue"
        title="Users"
        description="Who can sign in, what they can do, and which departments they work in."
        actions={<InviteUserButton departments={depts} roles={roles} />}
      />
      <DataTable
        bordered
        caption="People in this shop"
        columns={columns}
        minWidth={820}
        footer={<CalcFooter items={[{ label: "Count", value: list.length }, { label: "Active", value: list.filter((m) => m.active).length }, ...(["owner", "admin", "supervisor", "operator"] as const).map((r) => ({ label: ROLE_LABEL[r], value: list.filter((m) => m.role === r).length }))]} />}
      >
        {list.map((m) => {
          const name = m.profiles?.full_name || m.profiles?.email || "Unknown";
          const broad = m.role === "admin" || m.role === "owner";
          return (
            <Row key={m.id} className={cn(!m.active && "opacity-60")}>
              <Cell primary>
                <span className="flex items-center gap-2.5">
                  <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full border border-chip-teal-bd bg-chip-teal-bg text-xs font-semibold text-chip-teal-fg">{initials(m.profiles?.full_name, m.profiles?.email)}</span>
                  <span className="min-w-0">
                    <span className="block truncate font-medium">{name}{m.user_id === ctx.userId ? <span className="ml-1 font-normal text-muted">(you)</span> : null}</span>
                    <span className="block truncate text-xs font-normal text-muted">{m.profiles?.email}</span>
                  </span>
                </span>
              </Cell>
              <Cell label="Title" more>{m.job_title ?? "—"}</Cell>
              <Cell label="Role"><Chip size="sm" tone={ROLE_TONE[m.role]}>{ROLE_LABEL[m.role]}</Chip></Cell>
              <Cell label="Departments" more>
                {broad ? <Chip size="sm" tone="gray">All</Chip> : m.membership_departments.length ? (
                  <TagChips tags={m.membership_departments.map((d) => ({ label: deptName.get(d.department) ?? d.department, tone: departmentTone(d.department) }))} />
                ) : "—"}
              </Cell>
              <Cell label="Status">{m.active ? <StatusChip size="sm" spec={{ tone: "green", label: "Active" }} /> : <StatusChip size="sm" spec={{ tone: "gray", label: "Deactivated" }} />}</Cell>
              <Cell className="text-right">
                {m.role === "owner" && ctx.role !== "owner" ? null : (
                  <EditMemberButton
                    isSelf={m.user_id === ctx.userId}
                    departments={depts}
                    roles={roles}
                    member={{ membershipId: m.id, name, jobTitle: m.job_title ?? "", role: m.role, active: m.active, departments: m.membership_departments.map((d) => d.department) }}
                  />
                )}
              </Cell>
              <MoreCell />
            </Row>
          );
        })}
      </DataTable>
    </div>
  );
}
