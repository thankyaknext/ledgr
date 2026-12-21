import Link from "next/link";
import { FileUp } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { PageHeader } from "@/components/workspace/page-header";
import { DrawingIntake } from "@/features/work-orders/components/drawing-intake";
import { nextWorkOrderNumber } from "@/features/work-orders/drawing-text";

export const metadata = { title: "New from drawing" };

export default async function FromDrawingPage() {
  const ctx = await requireSession("supervisor");
  const { data } = await ctx.supabase.from("work_orders").select("number, customer").eq("organization_id", ctx.org.id).order("created_at", { ascending: false }).limit(1000);
  const orders = data ?? [];
  return (
    <div className="max-w-3xl">
      <PageHeader
        icon={FileUp}
        tone="blue"
        eyebrow={<Link href="/orders" className="hover:underline">Work orders</Link>}
        title="New from drawing"
        description="Choose the customer’s PDFs. The app reads the text in them and fills in the work order for you to check."
      />
      <DrawingIntake
        orgId={ctx.org.id}
        orgName={ctx.org.name}
        travelerOn={ctx.settings.traveler_enabled}
        suggestedNumber={nextWorkOrderNumber(orders.map((o) => o.number))}
        customers={[...new Set(orders.flatMap((o) => (o.customer ? [o.customer] : [])))]}
      />
    </div>
  );
}
