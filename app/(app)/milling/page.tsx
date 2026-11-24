import { requireDepartment } from "@/lib/auth/department";
import { DepartmentLogPage } from "@/features/production/department-page";
import { MillingDesigningNotice } from "@/features/milling/designing-notice";

export const metadata = { title: "Milling" };

export default async function MillingPage() {
  const ctx = await requireDepartment("milling");
  return <DepartmentLogPage ctx={ctx} department="milling" activeTab="pieces" intro={<MillingDesigningNotice ctx={ctx} />} />;
}
