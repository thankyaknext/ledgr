import { requireDepartment } from "@/lib/auth/department";
import { DepartmentLogPage } from "@/features/production/department-page";

export const metadata = { title: "Saw" };

export default async function SawPage() {
  const ctx = await requireDepartment("saw");
  return <DepartmentLogPage ctx={ctx} department="saw" activeTab="log" withCut />;
}
