import { requireDepartment } from "@/lib/auth/department";
import { DepartmentLogPage } from "@/features/production/department-page";

export const metadata = { title: "Cutter" };

export default async function CutterPage() {
  const ctx = await requireDepartment("cutter");
  return <DepartmentLogPage ctx={ctx} department="cutter" activeTab="log" withCut />;
}
