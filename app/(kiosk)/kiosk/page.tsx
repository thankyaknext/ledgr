import { headers } from "next/headers";
import { requireSession } from "@/lib/auth/session";
import { KioskDisplay } from "@/features/time-clock/components/kiosk-display";

export const metadata = { title: "Entrance code" };
export const dynamic = "force-dynamic";

export default async function KioskPage() {
  const ctx = await requireSession("supervisor");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return <KioskDisplay orgName={ctx.org.name} enabled={ctx.settings.presence_code_enabled} origin={`${proto}://${host}`} />;
}
