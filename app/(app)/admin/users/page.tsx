import { requireSession } from "@/lib/auth/session";
import { assignableRoles, ROLE_LABEL } from "@/lib/auth/roles";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { Table, TableWrap, TD, TH, THead, TR } from "@/components/ui/table";
import { EditMemberButton, InviteUserButton } from "@/features/admin/components/user-forms";
import { initials } from "@/lib/utils";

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
  return (
    <div>
      <PageHeader
        title="Users"
        description="Who can sign in, what they can do, and which departments they work in."
        actions={<InviteUserButton departments={depts} roles={roles} />}
      />
      <TableWrap>
        <Table>
          <THead>
            <tr><TH>Person</TH><TH>Title</TH><TH>Role</TH><TH>Departments</TH><TH>Status</TH><TH><span className="sr-only">Edit</span></TH></tr>
          </THead>
          <tbody>
            {(members ?? []).map((m) => {
              const name = m.profiles?.full_name || m.profiles?.email || "Unknown";
              const broad = m.role === "admin" || m.role === "owner";
              return (
                <TR key={m.id} className={m.active ? "" : "opacity-60"}>
                  <TD>
                    <div className="flex items-center gap-2.5">
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-2 text-xs font-semibold text-muted">{initials(m.profiles?.full_name, m.profiles?.email)}</span>
                      <div className="min-w-0">
                        <div className="truncate font-medium">{name}{m.user_id === ctx.userId ? <span className="ml-1 text-muted">(you)</span> : null}</div>
                        <div className="truncate text-xs text-muted">{m.profiles?.email}</div>
                      </div>
                    </div>
                  </TD>
                  <TD>{m.job_title ?? "—"}</TD>
                  <TD>{ROLE_LABEL[m.role]}</TD>
                  <TD className="text-muted">
                    {broad ? "All" : m.membership_departments.map((d) => deptName.get(d.department) ?? d.department).join(", ") || "—"}
                  </TD>
                  <TD>{m.active ? <Badge tone="success">Active</Badge> : <Badge>Deactivated</Badge>}</TD>
                  <TD className="text-right">
                    {m.role === "owner" && ctx.role !== "owner" ? null : (
                      <EditMemberButton
                        isSelf={m.user_id === ctx.userId}
                        departments={depts}
                        roles={roles}
                        member={{ membershipId: m.id, name, jobTitle: m.job_title ?? "", role: m.role, active: m.active, departments: m.membership_departments.map((d) => d.department) }}
                      />
                    )}
                  </TD>
                </TR>
              );
            })}
          </tbody>
        </Table>
      </TableWrap>
    </div>
  );
}
