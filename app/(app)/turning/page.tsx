import { requireDepartment } from "@/lib/auth/department";
import { DepartmentLogPage } from "@/features/production/department-page";

export const metadata = { title: "Turning" };

export default async function TurningPage() {
  const ctx = await requireDepartment("turning");
  return <DepartmentLogPage ctx={ctx} department="turning" activeTab="pieces" withSetup />;
}
