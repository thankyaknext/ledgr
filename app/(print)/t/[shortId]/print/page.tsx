import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/auth/session";
import { qrSvg, travelerLink } from "@/features/traveler/qr";
import { routeFor, STEP_META, countingFor } from "@/features/traveler/route";
import { PrintToolbar } from "@/features/traveler/components/print-toolbar";

export const metadata = { title: "Print traveler" };
export const dynamic = "force-dynamic";

/**
 * Printable traveler (letter, black and white, QR top-right) and a sheet of QR
 * stickers for the shop's existing paper work-order sheets. Supervisors and up.
 */
export default async function PrintTravelerPage({ params, searchParams }: { params: Promise<{ shortId: string }>; searchParams: Promise<{ layout?: string }> }) {
  const ctx = await requireSession("supervisor");
  const { shortId } = await params;
  const layout = (await searchParams).layout === "labels" ? "labels" : "sheet";
  if (!/^[a-z0-9]{6,12}$/i.test(shortId)) notFound();
  if (!ctx.settings.traveler_enabled) {
    return (
      <p className="mx-auto max-w-md rounded-lg border border-border bg-canvas p-6 text-center">
        The traveler isn&apos;t turned on for this shop. <Link className="text-accent underline" href="/admin/settings#traveler">Settings</Link>
      </p>
    );
  }

  const { data: t } = await ctx.supabase.from("travelers").select("short_id, work_order_id, token_version").eq("organization_id", ctx.org.id).eq("short_id", shortId.toLowerCase()).maybeSingle();
  if (!t) notFound();
  const [{ data: wo }, { data: link, error }] = await Promise.all([
    ctx.supabase.from("work_orders").select("*, parts(id, name, part_number, revision, material)").eq("id", t.work_order_id).eq("organization_id", ctx.org.id).single(),
    ctx.supabase.rpc("traveler_print_link", { p_work_order: t.work_order_id }),
  ]);
  if (!wo || error || !link) notFound();
  const { token, version } = link as { token: string; version: number };
  const url = travelerLink(t.short_id, token);
  const svg = await qrSvg(url);
  const size = `${Number(ctx.settings.traveler_qr_size_in)}in`;
  const route = routeFor({ requiresSaw: wo.requires_saw, requiresMilling: wo.requires_milling });
  const printed = new Intl.DateTimeFormat("en-CA", { timeZone: ctx.settings.timezone, dateStyle: "medium", timeStyle: "short" }).format(new Date());
  const parts = wo.parts.map((p) => [p.part_number + (p.revision ? ` rev ${p.revision}` : ""), p.name, p.material].filter(Boolean).join(" · "));
  const qr = (label: string) => (
    // The SVG is generated on the server from our own link text, so it's safe to inline.
    <div role="img" aria-label={label} className="shrink-0 [&_svg]:h-full [&_svg]:w-full" style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: svg }} />
  );

  return (
    <>
      <PrintToolbar shortId={t.short_id} workOrderId={wo.id} number={wo.number} layout={layout} svg={svg} />
      {/* Paper is always black on white, whatever the screen theme. */}
      <article
        data-print-sheet=""
        className="mx-auto max-w-[8.5in] bg-white p-[0.5in] text-[11pt] leading-snug text-black shadow-lift print:max-w-none print:p-0 print:shadow-none"
      >
        {layout === "sheet" ? (
          <>
            <header className="flex items-start justify-between gap-6 border-b-2 border-black pb-4">
              <div className="min-w-0">
                <div className="text-[9pt] font-semibold uppercase tracking-[0.12em]">Traveler · {ctx.org.name}</div>
                <h1 className="mt-1 text-[26pt] font-bold leading-none tracking-tight">{wo.number}</h1>
                <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[10.5pt]">
                  {wo.customer ? (<><dt className="font-semibold">Customer</dt><dd>{wo.customer}</dd></>) : null}
                  {wo.po_number ? (<><dt className="font-semibold">PO #</dt><dd>{wo.po_number}</dd></>) : null}
                  <dt className="font-semibold">Quantity</dt>
                  <dd>{wo.quantity_ordered} pcs</dd>
                  {wo.due_date ? (<><dt className="font-semibold">Due</dt><dd>{wo.due_date}</dd></>) : null}
                  {parts.length ? (<><dt className="font-semibold">Part{parts.length > 1 ? "s" : ""}</dt><dd>{parts.map((p) => <div key={p}>{p}</div>)}</dd></>) : null}
                  <dt className="font-semibold">Route</dt>
                  <dd>{[wo.requires_saw ? "Saw" : "Pre-cut (no saw)", wo.requires_milling ? "Milling" : null].filter(Boolean).join(" · ")}</dd>
                </dl>
              </div>
              <div className="flex flex-col items-center text-center">
                {qr(`QR code for traveler ${wo.number}`)}
                <div className="mt-1 font-mono text-[10pt] font-semibold tracking-wider">{t.short_id.toUpperCase()}</div>
                <div className="text-[8pt]">Scan to confirm a step</div>
              </div>
            </header>

            <table className="mt-5 w-full border-collapse text-[10.5pt]">
              <caption className="mb-2 text-left text-[9pt] font-semibold uppercase tracking-[0.12em]">Steps (paper backup: write here if a scan can&apos;t be done)</caption>
              <thead>
                <tr className="border-b-2 border-black text-left">
                  <th className="w-8 py-1.5 pr-2">#</th>
                  <th className="py-1.5 pr-2">Step</th>
                  <th className="w-24 py-1.5 pr-2">Pieces</th>
                  <th className="w-24 py-1.5 pr-2">Initials</th>
                  <th className="w-28 py-1.5">Date</th>
                </tr>
              </thead>
              <tbody>
                {route.map((s, i) => (
                  <tr key={s} className="border-b border-black/60 align-top">
                    <td className="py-3 pr-2 font-semibold">{i + 1}</td>
                    <td className="py-3 pr-2">
                      <div className="font-semibold">{STEP_META[s].label}</div>
                      <div className="text-[8.5pt]">{STEP_META[s].who.replace(/^the /, "")}</div>
                      {s === "material_received" ? <div className="mt-2 text-[9pt]">Material / heat / lot: ____________________________</div> : null}
                      {s === "shipped" ? <div className="mt-2 text-[9pt]">Carrier / tracking: ____________________________</div> : null}
                    </td>
                    <td className="py-3 pr-2">{countingFor(s, { requiresSaw: wo.requires_saw, requiresMilling: wo.requires_milling }) === "binary" ? "—" : `____ / ${wo.quantity_ordered}`}</td>
                    <td className="py-3 pr-2">______</td>
                    <td className="py-3">________</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <section className="mt-5">
              <div className="text-[9pt] font-semibold uppercase tracking-[0.12em]">Notes</div>
              {wo.notes ? <p className="mt-1">{wo.notes}</p> : null}
              <div className="mt-2 h-[1.4in] border border-black/60" />
            </section>

            <footer className="mt-4 border-t border-black/60 pt-2 text-[8pt]">
              Printed {printed} by {ctx.profile.full_name} · QR version {version}. If a newer copy is printed, this one stops working when scanned.
              The scan link holds no job or personal details; you must be signed in to {ctx.org.name.replace(/\.$/, "")} to use it.
            </footer>
          </>
        ) : (
          <>
            <p className="mb-4 text-[9pt] print:hidden">
              Cut these out and stick one on each paper work-order sheet or material tag for {wo.number}. They all open the same traveler.
            </p>
            <div className="grid grid-cols-2 gap-[0.3in]">
              {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="flex items-center gap-3 border border-dashed border-black/60 p-3 [break-inside:avoid]">
                  {qr(`QR sticker ${i + 1} for ${wo.number}`)}
                  <div className="min-w-0">
                    <div className="text-[16pt] font-bold leading-tight">{wo.number}</div>
                    {parts[0] ? <div className="text-[9pt]">{parts[0]}</div> : null}
                    <div className="text-[9pt]">{wo.quantity_ordered} pcs{wo.customer ? ` · ${wo.customer}` : ""}</div>
                    <div className="mt-1 font-mono text-[9pt] font-semibold tracking-wider">{t.short_id.toUpperCase()}</div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </article>
      <p className="mx-auto mt-3 max-w-[8.5in] break-all text-xs text-muted print:hidden">
        Link in the code: <span className="font-mono">{url}</span>
      </p>
    </>
  );
}
