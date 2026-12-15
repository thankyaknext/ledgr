import Link from "next/link";
import { notFound } from "next/navigation";
import { Copy, ClipboardCheck, SlidersHorizontal } from "lucide-react";
import { requireDepartment } from "@/lib/auth/department";
import { canEditLog } from "@/lib/auth/roles";
import { PageHeader } from "@/components/ui/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatLength } from "@/lib/units";
import { machinesFor } from "@/features/production/queries";
import { SetupEditor } from "@/features/turning/components/setup-editor";
import { SetupPhotos } from "@/features/turning/components/setup-photos";

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[140px_1fr] gap-2 py-1.5 text-sm">
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 break-words">{value === null || value === undefined || value === "" ? "—" : value}</dd>
    </div>
  );
}

export default async function SetupPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireDepartment("turning");
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data: s } = await ctx.supabase
    .from("setups")
    .select("*, machines:machines!setups_organization_id_machine_id_fkey(name), work_orders:work_orders!setups_organization_id_work_order_id_fkey(number), parts:parts!setups_organization_id_part_id_fkey(name), profiles:profiles!setups_set_up_by_fkey(full_name), setup_photos(id, storage_path, caption), inspection_records(id, type, result, approved_at, inspected_at, deleted_at)")
    .eq("id", id)
    .eq("organization_id", ctx.org.id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!s) notFound();
  const paths = s.setup_photos.map((p) => p.storage_path);
  const { data: signed } = paths.length ? await ctx.supabase.storage.from("shop-photos").createSignedUrls(paths, 3600) : { data: [] };
  const urlFor = new Map((signed ?? []).map((x) => [x.path, x.signedUrl]));
  const photos = s.setup_photos.map((p) => ({ id: p.id, caption: p.caption, url: urlFor.get(p.storage_path) ?? null }));
  const editable = s.status === "draft" && canEditLog({ role: ctx.role, userId: ctx.userId, ownerId: s.set_up_by, department: "turning", myDepartments: ctx.myDepartments });
  const machines = editable ? await machinesFor(ctx, "turning") : [];
  const layout = (Array.isArray(s.tool_layout) ? s.tool_layout : []) as { station?: string; tool?: string; offset?: string }[];
  const firstRuns = s.inspection_records.filter((r) => r.type === "first_run" && !r.deleted_at);
  const approved = firstRuns.some((r) => r.approved_at);
  const mins = s.started_at && s.ended_at ? Math.round((Date.parse(s.ended_at) - Date.parse(s.started_at)) / 60000) : null;
  const str = (x: unknown) => (x === null || x === undefined ? "" : String(x));

  return (
    <div className="space-y-6">
      <PageHeader icon={SlidersHorizontal} tone="teal"
        eyebrow={<Link href="/turning/setups" className="hover:underline">Setups</Link>}
        title={<span className="flex flex-wrap items-center gap-2">{s.part_number} · {s.operation} v{s.version} {s.status === "draft" ? <Badge tone="warning">Draft</Badge> : <Badge tone="success">Final</Badge>}</span>}
        description={`${s.parts?.name ?? ""} · ${s.work_orders?.number ?? ""} · ${s.machines?.name ?? "no machine"} · set up by ${s.profiles?.full_name ?? "—"} on ${s.setup_date}`}
        actions={
          <>
            <Button asChild variant="secondary"><Link href={`/turning/inspection/new?type=first_run&setup=${s.id}`}><ClipboardCheck /> First-run inspection</Link></Button>
            {s.status === "final" ? <Button asChild><Link href="/turning/setups/new"><Copy /> Reuse for a new job</Link></Button> : null}
          </>
        }
      />
      <div className={`rounded-md px-3 py-2.5 text-sm ${approved ? "bg-success-soft text-success" : "bg-warning-soft text-warning"}`} role="status">
        {approved ? "First run approved for this setup." : firstRuns.length ? "First run recorded, waiting for supervisor approval." : "No first-run inspection yet. Inspect the first piece before running production."}
      </div>

      {editable ? (
        <SetupEditor
          id={s.id}
          machines={machines}
          startedAt={s.started_at}
          endedAt={s.ended_at}
          initial={{
            machine_id: s.machine_id ?? "",
            operation: s.operation,
            chuck: str(s.chuck),
            jaw_type: str(s.jaw_type),
            jaw_bore_size: str(s.jaw_bore_size),
            collet: str(s.collet),
            tailstock: s.tailstock,
            steady_rest: s.steady_rest,
            workholding_notes: str(s.workholding_notes),
            stick_out: str(s.stick_out),
            stop_position: str(s.stop_position),
            program_name: str(s.program_name),
            program_revision: str(s.program_revision),
            tool_layout: layout.map((r) => ({ station: str(r.station), tool: str(r.tool), offset: str(r.offset) })),
            notes: str(s.notes),
          }}
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Workholding</CardTitle></CardHeader>
            <CardContent>
              <dl>
                <Row label="Chuck" value={s.chuck} />
                <Row label="Jaws" value={s.jaw_type} />
                <Row label="Jaw bore" value={s.jaw_bore_size !== null ? formatLength(s.jaw_bore_size, s.unit) : null} />
                <Row label="Collet" value={s.collet} />
                <Row label="Tailstock" value={s.tailstock ? "Yes" : "No"} />
                <Row label="Steady rest" value={s.steady_rest ? "Yes" : "No"} />
                <Row label="Stick-out" value={s.stick_out !== null ? formatLength(s.stick_out, s.unit) : null} />
                <Row label="Stop position" value={s.stop_position} />
                <Row label="Notes" value={s.workholding_notes} />
              </dl>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Program & timing</CardTitle></CardHeader>
            <CardContent>
              <dl>
                <Row label="Program" value={s.program_name ? `${s.program_name}${s.program_revision ? ` rev ${s.program_revision}` : ""}` : null} />
                <Row label="Setup time" value={mins !== null ? `${mins} min` : null} />
                <Row label="Finalized" value={s.finalized_at ? new Intl.DateTimeFormat("en-CA", { dateStyle: "medium", timeStyle: "short", timeZone: ctx.settings.timezone }).format(new Date(s.finalized_at)) : null} />
                <Row label="Copied from" value={s.cloned_from_id ? <Link className="text-accent hover:underline" href={`/turning/setups/${s.cloned_from_id}`}>Previous version</Link> : "Original"} />
              </dl>
              {s.notes ? <p className="mt-3 whitespace-pre-wrap rounded-md bg-surface p-3 text-sm">{s.notes}</p> : null}
            </CardContent>
          </Card>
          <Card className="lg:col-span-2">
            <CardHeader><CardTitle>Tool layout</CardTitle></CardHeader>
            <CardContent>
              {layout.length === 0 ? <p className="text-sm text-muted">No tools listed.</p> : (
                <ul className="divide-y divide-border text-sm">
                  {layout.map((r, i) => (
                    <li key={i} className="grid grid-cols-[64px_1fr] gap-2 py-2 sm:grid-cols-[80px_1fr_1fr]">
                      <span className="font-medium tabular">{r.station}</span><span>{r.tool}</span><span className="col-start-2 text-muted sm:col-start-auto">{r.offset}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      )}
      <SetupPhotos orgId={ctx.org.id} setupId={s.id} photos={photos} editable={editable} />
    </div>
  );
}
