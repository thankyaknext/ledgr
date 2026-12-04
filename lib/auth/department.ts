import "server-only";
import { notFound, redirect } from "next/navigation";
import { requireSession, type SessionContext } from "./session";
import { CHECKLIST_ONLY } from "@/lib/features";

/** Department routes: the module must be enabled and the user assigned to it. */
export async function requireDepartment(key: string): Promise<SessionContext> {
  const ctx = await requireSession();
  if (!ctx.departments.some((d) => d.key === key)) notFound();
  if (!ctx.myDepartments.includes(key)) redirect(CHECKLIST_ONLY ? "/account?denied=turning" : "/dashboard?denied=1");
  return ctx;
}
