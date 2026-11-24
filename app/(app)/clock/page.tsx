import Link from "next/link";
import { requireSession } from "@/lib/auth/session";
import { PageHeader } from "@/components/ui/page-header";
import { ClockCardServer } from "@/features/time-clock/components/clock-card-server";
import { PrivacyText } from "@/features/time-clock/components/privacy-notice";
import { Card, CardContent } from "@/components/ui/card";

export const metadata = { title: "Clock" };

export default async function ClockPage() {
  const ctx = await requireSession();
  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title="Clock" description="Clock in when you arrive at the shop and out when you leave." />
      <ClockCardServer ctx={ctx} compact />
      <div className="mt-4 flex justify-center">
        <Link href="/timesheet" className="text-sm font-medium text-accent hover:underline">View my timesheet</Link>
      </div>
      <Card className="mt-8 bg-surface">
        <CardContent>
          <h2 className="mb-2 text-sm font-semibold">About location</h2>
          <PrivacyText />
        </CardContent>
      </Card>
    </div>
  );
}
