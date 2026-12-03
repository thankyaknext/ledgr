import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { PageHeader } from "@/components/ui/page-header";
import { SiteEditor } from "@/features/admin/components/site-editor";

export const metadata = { title: "Edit site" };

export default async function SiteEditPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireSession("admin");
  const { id } = await params;
  const orgMax = Number(ctx.settings.max_accuracy_m);
  if (id === "new") {
    return (
      <div>
        <PageHeader title="Add site" description="Drop the pin on the building and size the circle to cover the lot." eyebrow="Sites" />
        <SiteEditor orgMaxAccuracy={orgMax} initial={{ name: "", lat: 53.5461, lng: -113.4938, radius_m: 100, max_accuracy_m: null, shape: "circle", active: true }} />
      </div>
    );
  }
  const { data: site } = await ctx.supabase.from("sites").select("*").eq("id", id).eq("organization_id", ctx.org.id).maybeSingle();
  if (!site) notFound();
  return (
    <div>
      <PageHeader title={site.name} eyebrow="Sites" />
      <SiteEditor
        orgMaxAccuracy={orgMax}
        initial={{ id: site.id, name: site.name, lat: site.lat, lng: site.lng, radius_m: Number(site.radius_m), max_accuracy_m: site.max_accuracy_m === null ? null : Number(site.max_accuracy_m), shape: site.shape === "square" ? "square" : "circle", active: site.active }}
      />
    </div>
  );
}
