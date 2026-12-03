import Link from "next/link";
import { MapPin, Plus } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
        <ul className="divide-y divide-border rounded-lg border border-border">
          {sites.map((s) => (
            <li key={s.id}>
              <Link href={`/admin/sites/${s.id}`} className="flex min-h-14 items-center justify-between gap-3 px-4 py-3 hover:bg-surface">
                <div className="min-w-0">
                  <div className="font-medium">{s.name}</div>
                  <div className="text-sm text-muted tabular">
                    {s.lat.toFixed(5)}, {s.lng.toFixed(5)} · {s.shape === "square" ? `square ${Number(s.radius_m) * 2} × ${Number(s.radius_m) * 2} m` : `radius ${Number(s.radius_m)} m`} · accuracy ≤ {Number(s.max_accuracy_m ?? ctx.settings.max_accuracy_m)} m
                  </div>
                </div>
                {s.active ? <Badge tone="success">Active</Badge> : <Badge>Inactive</Badge>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
