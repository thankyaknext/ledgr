import Link from "next/link";
import { MapPin, Plus } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { PageHeader } from "@/components/workspace/page-header";
import { GalleryView } from "@/components/workspace/gallery-view";
import { StatusChip, Chip } from "@/components/workspace/chip";
import { IconTile } from "@/components/workspace/page-header";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FormAlert } from "@/components/ui/form-alert";

export const metadata = { title: "Sites & geofence" };

export default async function SitesPage({ searchParams }: { searchParams: Promise<{ welcome?: string }> }) {
  const ctx = await requireSession("admin");
  const sp = await searchParams;
  const { data: sites } = await ctx.supabase.from("sites").select("*").eq("organization_id", ctx.org.id).order("name");
  return (
    <div>
      <PageHeader
        icon={MapPin}
        tone="green"
        title="Sites & geofence"
        description="People can only clock in or out inside an active site's circle."
        actions={<Button asChild><Link href="/admin/sites/new"><Plus /> Add site</Link></Button>}
      />
      {sp.welcome ? (
        <FormAlert tone="success" title="Your organization is ready" className="mb-6">
          Start by adding your shop as a site, then invite your team from Users.
        </FormAlert>
      ) : null}
      {!sites || sites.length === 0 ? (
        <EmptyState icon={MapPin} title="No sites yet" description="Add your shop so people can clock in." action={<Button asChild><Link href="/admin/sites/new">Add your shop</Link></Button>} />
      ) : (
        <GalleryView label="Sites" newHref="/admin/sites/new" newLabel="Add site">
          {sites.map((s) => (
            <li key={s.id}>
              <Link href={`/admin/sites/${s.id}`} className="block h-full rounded-lg border border-border bg-canvas p-4 transition-shadow duration-150 hover:shadow-lift">
                <div className="flex items-start gap-3">
                  <IconTile icon={MapPin} tone={s.active ? "green" : "gray"} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold underline decoration-border-strong underline-offset-4">{s.name}</div>
                    <div className="mt-0.5 text-xs text-muted tabular">{s.lat.toFixed(5)}, {s.lng.toFixed(5)}</div>
                  </div>
                  <StatusChip size="sm" spec={s.active ? { tone: "green", label: "Active" } : { tone: "gray", label: "Inactive" }} />
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <Chip size="sm" tone="teal" className="tabular">{s.shape === "square" ? `Square ${Number(s.radius_m) * 2} × ${Number(s.radius_m) * 2} m` : `Circle r ${Number(s.radius_m)} m`}</Chip>
                  <Chip size="sm" tone="gray" className="tabular">Accuracy ≤ {Number(s.max_accuracy_m ?? ctx.settings.max_accuracy_m)} m</Chip>
                </div>
              </Link>
            </li>
          ))}
        </GalleryView>
      )}
    </div>
  );
}
