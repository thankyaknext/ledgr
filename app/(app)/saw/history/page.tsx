import { requireDepartment } from "@/lib/auth/department";
import { DepartmentHistoryPage } from "@/features/production/department-history";

export const metadata = { title: "Saw history" };

export default async function SawHistoryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ctx = await requireDepartment("saw");
  return <DepartmentHistoryPage ctx={ctx} department="saw" activeTab="history" searchParams={await searchParams} showStock />;
}
