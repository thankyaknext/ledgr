import type { Database } from "@/lib/database.types";

export type AppRole = Database["public"]["Enums"]["app_role"];

const RANK: Record<AppRole, number> = { operator: 1, supervisor: 2, admin: 3, owner: 4 };

export const ROLE_LABEL: Record<AppRole, string> = {
  operator: "Operator",
  supervisor: "Supervisor",
  admin: "Admin",
  owner: "Owner",
};

export const ROLES: AppRole[] = ["operator", "supervisor", "admin", "owner"];

/** UI convenience only. The database enforces the same rules with RLS. */
export function atLeast(role: AppRole | null | undefined, min: AppRole): boolean {
  if (!role) return false;
  return RANK[role] >= RANK[min];
}

export function canEditLog(opts: {
  role: AppRole;
  userId: string;
  ownerId: string;
  department: string;
  myDepartments: string[];
}): boolean {
  if (opts.ownerId === opts.userId) return true;
  if (atLeast(opts.role, "admin")) return true;
  return atLeast(opts.role, "supervisor") && opts.myDepartments.includes(opts.department);
}

/** Roles a given actor may assign to others. */
export function assignableRoles(actor: AppRole): AppRole[] {
  return actor === "owner" ? ROLES : ROLES.filter((r) => r !== "owner");
}
