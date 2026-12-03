import { requireDepartment } from "@/lib/auth/department";
import { DepartmentHistoryPage } from "@/features/production/department-history";

export const metadata = { title: "Cutter history" };

export default async function CutterHistoryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const ctx = await requireDepartment("cutter");
  return <DepartmentHistoryPage ctx={ctx} department="cutter" activeTab="history" searchParams={await searchParams} showStock />;
}
