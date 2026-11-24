import { requireSession } from "@/lib/auth/session";
import { PageHeader } from "@/components/ui/page-header";

export default async function DashboardPage() {
  const ctx = await requireSession();
  return <PageHeader title={`Hello, ${ctx.profile.full_name.split(" ")[0] || "there"}`} description={ctx.org.name} />;
}
