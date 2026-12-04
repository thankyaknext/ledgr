import Link from "next/link";
import { notFound } from "next/navigation";
import { requireDepartment } from "@/lib/auth/department";
import { PageHeader } from "@/components/ui/page-header";
import { FormAlert } from "@/components/ui/form-alert";
import { Button } from "@/components/ui/button";
import { CHECK_STATUS_LABEL } from "@/features/turning/checklist";
import { checksForDay, today } from "@/features/turning/checklist-queries";
import { ChecklistForm } from "@/features/turning/components/checklist-form";
import { CheckCell } from "@/features/turning/components/check-cell";
import { ClearCheckButton } from "@/features/turning/components/clear-check-button";
import { atLeast } from "@/lib/auth/roles";
import { CHECKLIST_ONLY } from "@/lib/features";

export const metadata = { title: "Machine checklist" };

export default async function MachineChecklistPage({ params }: { params: Promise<{ machineId: string }> }) {
  const ctx = await requireDepartment("turning");
  const { machineId } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(machineId)) notFound();
  const { data: machine } = await ctx.supabase.from("machines").select("id, name, department, status").eq("id", machineId).eq("organization_id", ctx.org.id).maybeSingle();
  if (!machine) notFound();
  const check = (await checksForDay(ctx, today(ctx))).get(machine.id);
  const time = new Intl.DateTimeFormat("en-CA", { hour: "numeric", minute: "2-digit", timeZone: ctx.settings.timezone });

  return (
    <div className="mx-auto max-w-xl">
      <PageHeader eyebrow={<Link href="/turning/checklist" className="hover:underline">Daily checklist</Link>} title={`${machine.name} · daily check`} description="Before running the machine, check each item." />
      {check ? (
        <div className="space-y-4">
          <FormAlert
            tone={check.blocked ? "error" : check.hasIssue ? "warning" : "success"}
            title={check.blocked ? "Blocked: problem reported" : check.hasIssue ? "Problem cleared by a supervisor" : "Checked and signed"}
          >
            Signed by {check.checkedBy} at {time.format(new Date(check.checkedAt))}.
            {check.blocked ? " This lathe can't run until a supervisor clears the problem." : null}
            {check.clearedAt ? ` Cleared by ${check.clearedBy} at ${time.format(new Date(check.clearedAt))}: ${check.clearNote}` : null}
          </FormAlert>
          <ul className="divide-y divide-border rounded-lg border border-border">
            {check.items.map((i) => (
              <li key={i.key} className="flex items-center justify-between px-4 py-3 text-sm">
                <span>{i.label}</span>
                <span className="flex items-center gap-2"><CheckCell status={i.status} /><span className="text-muted">{CHECK_STATUS_LABEL[i.status]}</span></span>
              </li>
            ))}
          </ul>
          {check.notes ? <p className="rounded-md bg-surface p-3 text-sm">{check.notes}</p> : null}
          {check.blocked ? (
            atLeast(ctx.role, "supervisor") ? <ClearCheckButton checkId={check.id} machineName={machine.name} problem={check.notes} /> : null
          ) : CHECKLIST_ONLY ? (
            <Button asChild size="lg" className="w-full"><Link href="/turning/checklist">Back to all lathes</Link></Button>
          ) : (
            <Button asChild size="lg" className="w-full"><Link href="/turning">Log pieces</Link></Button>
          )}
        </div>
      ) : (
        <ChecklistForm machineId={machine.id} machineName={machine.name} userName={ctx.profile.full_name || ctx.email} />
      )}
    </div>
  );
}
