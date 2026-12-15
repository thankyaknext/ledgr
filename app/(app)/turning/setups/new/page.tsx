import { SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { requireDepartment } from "@/lib/auth/department";
import { PageHeader } from "@/components/ui/page-header";
import { machinesFor, recentJobs } from "@/features/production/queries";
import { SetupStarter } from "@/features/turning/components/setup-starter";

export const metadata = { title: "Start setup" };

export default async function NewSetupPage() {
  const ctx = await requireDepartment("turning");
  const [recent, machines] = await Promise.all([recentJobs(ctx, "turning"), machinesFor(ctx, "turning")]);
  return (
    <div>
      <PageHeader icon={SlidersHorizontal} tone="teal" eyebrow={<Link href="/turning/setups" className="hover:underline">Setups</Link>} title="Start a setup" description="Pick the job. If this part has been run before, reuse the last setup and change only what is different." />
      <SetupStarter recent={recent} machines={machines} initialJob={recent[0] ?? null} />
    </div>
  );
}
