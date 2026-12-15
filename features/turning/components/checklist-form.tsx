"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCheck, PenLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";
import { FormAlert } from "@/components/ui/form-alert";
import { cn, newIdempotencyKey } from "@/lib/utils";
import { toneClasses } from "@/components/workspace/chip";
import { CalcFooter, StickyActionBar } from "@/components/workspace/section";
import { CHECK_ANSWER } from "@/lib/chips";
import { LATHE_CHECKS, type CheckStatus } from "../checklist";
import { signOffChecklist } from "../checklist-actions";

/* Selected answers take their chip colour, with a stronger border so the choice reads under shop lights. */
const TONE: Record<CheckStatus, string> = {
  ok: cn(toneClasses(CHECK_ANSWER.ok.tone).chip, "border-chip-green-dot"),
  fixed: cn(toneClasses(CHECK_ANSWER.fixed.tone).chip, "border-chip-blue-dot"),
  issue: cn(toneClasses(CHECK_ANSWER.issue.tone).chip, "border-chip-red-dot"),
};

export function ChecklistForm({ machineId, machineName, userName }: { machineId: string; machineName: string; userName: string }) {
  const router = useRouter();
  const [answers, setAnswers] = React.useState<Record<string, CheckStatus>>({});
  const [notes, setNotes] = React.useState("");
  const [confirmed, setConfirmed] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  const key = React.useRef(newIdempotencyKey());
  const answered = LATHE_CHECKS.filter((c) => answers[c.key]).length;
  const hasIssue = Object.values(answers).includes("issue");
  const complete = answered === LATHE_CHECKS.length;

  return (
    <form
      className="space-y-5"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        start(async () => {
          const res = await signOffChecklist({ machineId, answers, notes: notes || undefined, confirmed, idempotencyKey: key.current });
          if (!res.ok) return setError(res.error);
          toast.success(res.message ?? "Signed");
          router.push("/turning/checklist");
          router.refresh();
        });
      }}
    >
      {error ? <FormAlert>{error}</FormAlert> : null}
      <div className="flex items-center justify-between gap-3">
        <CalcFooter className="px-0" items={[{ label: "Checked", value: `${answered}/${LATHE_CHECKS.length}` }, ...(hasIssue ? [{ label: "Problems", value: Object.values(answers).filter((a) => a === "issue").length }] : [])]} />
        <Button type="button" variant="secondary" size="sm" onClick={() => setAnswers(Object.fromEntries(LATHE_CHECKS.map((c) => [c.key, answers[c.key] ?? "ok"])))}>
          <CheckCheck /> Mark the rest OK
        </Button>
      </div>

      <ul className="divide-y divide-border rounded-lg border border-border">
        {LATHE_CHECKS.map((c, i) => (
          <li key={c.key} className="px-3 py-3 sm:px-4">
            <fieldset>
              <legend className="mb-2 flex items-center gap-2 font-medium">
                <span aria-hidden className="flex size-6 items-center justify-center rounded-full border border-border text-xs text-subtle tabular">{i + 1}</span>
                {c.label}
              </legend>
              <div className="grid grid-cols-3 gap-1.5" role="radiogroup">
                {(["ok", "fixed", "issue"] as const).map((s) => (
                  <label
                    key={s}
                    className={cn(
                      "flex min-h-12 cursor-pointer items-center justify-center rounded-full border px-2 text-center text-sm font-medium transition-colors duration-150 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-focus",
                      answers[c.key] === s ? TONE[s] : "border-border-strong hover:bg-hover",
                    )}
                  >
                    <input type="radio" name={`check-${c.key}`} className="sr-only" checked={answers[c.key] === s} onChange={() => setAnswers({ ...answers, [c.key]: s })} />
                    {s === "ok" ? "OK" : s === "fixed" ? c.fixedLabel : "Problem"}
                  </label>
                ))}
              </div>
            </fieldset>
          </li>
        ))}
      </ul>

      <Field label={hasIssue ? "Describe the problem (required)" : "Notes"} htmlFor="check-notes" required={hasIssue}>
        <Textarea id="check-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={hasIssue ? "Conveyor jams on reverse, told Jeffrey" : "Optional"} />
      </Field>

      <div className="smallcaps text-subtle">Sign-off</div>
      <label className="-mt-3 flex min-h-12 cursor-pointer items-start gap-3 rounded-lg border border-border bg-band p-4 text-sm">
        <input type="checkbox" className="mt-0.5 size-5 accent-[var(--sl-accent)]" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
        <span>
          I, <strong>{userName}</strong>, checked <strong>{machineName}</strong> myself today before running it.
        </span>
      </label>

      <StickyActionBar>
        <Button type="submit" size="xl" className="w-full" loading={pending} disabled={!complete || !confirmed || (hasIssue && notes.trim().length < 3)}>
          <PenLine aria-hidden /> Sign off checklist
        </Button>
      </StickyActionBar>
      <p className="text-center text-xs text-muted">Signing records your name and the time. A signed checklist cannot be changed.</p>
    </form>
  );
}
