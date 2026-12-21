import Link from "next/link";
import { notFound } from "next/navigation";
import { Route, ListChecks, History as HistoryIcon, Factory, Settings, QrCode } from "lucide-react";
import { requireSession } from "@/lib/auth/session";
import { atLeast } from "@/lib/auth/roles";
import { PageHeader } from "@/components/workspace/page-header";
import { SectionHeading, CalcFooter } from "@/components/workspace/section";
import { Chip } from "@/components/workspace/chip";
import { EmptyState } from "@/components/ui/empty-state";
import { FormAlert } from "@/components/ui/form-alert";
import { Button } from "@/components/ui/button";
import { partStages } from "@/features/work-orders/progress";
import { StageBars } from "@/features/work-orders/components/stage-bars";
import { openTraveler, loadTraveler } from "@/features/traveler/queries";
import { currentStep, deriveState, STEP_META } from "@/features/traveler/route";
import { ScanPanel } from "@/features/traveler/components/scan-panel";
import { ExceptionDialog } from "@/features/traveler/components/exception-dialog";
import { StepList, History } from "@/features/traveler/components/traveler-view";

export const metadata = { title: "Traveler" };

export default async function TravelerPage({ params, searchParams }: { params: Promise<{ shortId: string }>; searchParams: Promise<{ k?: string }> }) {
  const ctx = await requireSession();
  const { shortId } = await params;
  const { k } = await searchParams;
  if (!/^[a-z0-9]{6,12}$/i.test(shortId)) notFound();

  if (!ctx.settings.traveler_enabled) {
    return (
      <div>
        <PageHeader icon={Route} title="Traveler" />
        <EmptyState
          icon={Route}
          title="The traveler isn't turned on for this shop"
          description="Nothing was recorded. An admin can turn it on in Settings."
          action={atLeast(ctx.role, "admin") ? <Button asChild variant="secondary"><Link href="/admin/settings#traveler"><Settings /> Open settings</Link></Button> : undefined}
        />
      </div>
    );
  }

  const opened = await openTraveler(ctx, shortId, k ?? null);
  if (!opened) notFound();
  const data = await loadTraveler(ctx, opened.work_order_id);
  if (!data) notFound();
  const { wo, input, history, machines } = data;
  const state = deriveState(input);
  const cur = currentStep(state);
  const supervisor = atLeast(ctx.role, "supervisor");
  // An old or tampered printout: show the job, but no buttons, so the paper in use is always the newest.
  const stale = opened.token_status === "replaced" || opened.token_status === "invalid";
  const closed = wo.status === "completed" || wo.status === "cancelled";
  const actor = { role: ctx.role, departments: ctx.myDepartments };
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: ctx.settings.timezone }).format(new Date());
  const stagesBy = await partStages(ctx, { workOrderIds: [wo.id] });
  const routeChips = [!wo.requires_saw ? "Pre-cut" : null, wo.requires_milling ? "Goes to milling" : null].filter(Boolean) as string[];

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader
        icon={Route}
        eyebrow={<span>Traveler · <span className="tabular">{opened.short_id}</span></span>}
        title={wo.number}
        description={[wo.customer, wo.po_number ? `PO# ${wo.po_number}` : null, `${wo.quantity_ordered} pcs`, wo.due_date ? `Due ${wo.due_date}` : null].filter(Boolean).join(" · ")}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="secondary"><Link href={`/orders/${wo.id}`}>Work order</Link></Button>
            {supervisor ? <Button asChild variant="secondary"><Link href={`/t/${opened.short_id}/print`}><QrCode /> Print / QR</Link></Button> : null}
          </div>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Chip tone={cur === "done" ? "green" : "teal"} dot>{cur === "done" ? "All steps done" : `At: ${STEP_META[cur].label}`}</Chip>
        {routeChips.map((c) => <Chip key={c} tone="gray">{c}</Chip>)}
        {wo.parts.map((p) => <Chip key={p.id} tone="gray">{p.part_number}{p.revision ? ` rev ${p.revision}` : ""}</Chip>)}
      </div>

      {stale ? (
        <FormAlert tone="warning" title={opened.token_status === "replaced" ? "This printout was replaced" : "This QR code doesn't match"} className="mb-4">
          {opened.token_status === "replaced" ? "A newer traveler was printed for this job." : "The code is damaged or not from this job's printout."} Use the newest printout;
          nothing can be confirmed from this one.
        </FormAlert>
      ) : null}
      {closed ? (
        <FormAlert tone="info" className="mb-4">This work order is {wo.status === "completed" ? "completed" : "cancelled"}. New confirmations are off.</FormAlert>
      ) : null}

      {!stale && !closed ? (
        <section className="mb-8" aria-label="Confirm a step">
          <ScanPanel
            workOrderId={wo.id}
            shortId={opened.short_id}
            input={input}
            actor={actor}
            machines={machines}
            today={today}
            source={opened.token_status === "valid" ? "traveler_qr" : "manual"}
            requireHeatLot={ctx.settings.traveler_require_heat_lot}
            requireCarrier={ctx.settings.traveler_require_carrier}
          />
        </section>
      ) : null}

      <section className="mb-8">
        <SectionHeading title="Route" icon={ListChecks} actions={supervisor && !stale ? <ExceptionDialog workOrderId={wo.id} shortId={opened.short_id} input={input} actor={actor} /> : null} />
        <StepList state={state} current={cur} />
        <CalcFooter
          items={[
            { label: "Shipped", value: `${state.find((s) => s.step === "shipped")?.total ?? 0}/${wo.quantity_ordered}` },
            ...(wo.requires_saw ? [{ label: "Cut (saw log)", value: input.sawTotal }] : []),
          ]}
        />
      </section>

      {stagesBy.size ? (
        <section className="mb-8">
          <SectionHeading title="Machining" icon={Factory} />
          <div className="space-y-4">
            {wo.parts.map((p) => {
              const st = stagesBy.get(p.id);
              return st ? (
                <div key={p.id}>
                  <div className="mb-2 text-sm font-medium">{p.part_number}</div>
                  <StageBars stages={st.stages} required={st.required} label={p.part_number} />
                </div>
              ) : null;
            })}
          </div>
        </section>
      ) : null}

      <section>
        <SectionHeading title="History" icon={HistoryIcon} count={history.length} />
        <History rows={history} tz={ctx.settings.timezone} />
      </section>
    </div>
  );
}
