import Link from "next/link";
import { requireSession } from "@/lib/auth/session";
import { Clock, MapPin } from "lucide-react";
import { PageHeader } from "@/components/workspace/page-header";
import { SectionHeading } from "@/components/workspace/section";
import { ClockCardServer } from "@/features/time-clock/components/clock-card-server";
import { PrivacyText } from "@/features/time-clock/components/privacy-notice";

export const metadata = { title: "Clock" };

export default async function ClockPage() {
  const ctx = await requireSession();
  return (
    <div className="mx-auto max-w-xl">
      <PageHeader icon={Clock} title="Clock" description="Clock in when you arrive at the shop and out when you leave." />
      <ClockCardServer ctx={ctx} compact />
      <div className="mt-4 flex justify-center">
        <Link href="/timesheet" className="inline-flex min-h-11 items-center text-sm font-medium text-accent hover:underline">View my timesheet</Link>
      </div>
      <section className="mt-10" aria-labelledby="about-location">
        <SectionHeading id="about-location" title="About location" icon={MapPin} band level={3} />
        <div className="px-3 text-sm"><PrivacyText /></div>
      </section>
    </div>
  );
}
