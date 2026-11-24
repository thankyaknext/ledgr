"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { History, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field } from "@/components/ui/field";
import { NumberInput, Textarea } from "@/components/ui/input";
import { FormAlert } from "@/components/ui/form-alert";
import { HistoryDialog } from "@/features/audit/history-dialog";
import { deleteProductionLog, updateProductionLog } from "../actions";

export function LogRowActions({ log, canEdit, canSeeHistory, timezone }: { log: { id: string; pieces: number; notes: string | null }; canEdit: boolean; canSeeHistory: boolean; timezone: string }) {
  const router = useRouter();
  const [mode, setMode] = React.useState<"edit" | "delete" | "history" | null>(null);
  const [pieces, setPieces] = React.useState(String(log.pieces));
  const [notes, setNotes] = React.useState(log.notes ?? "");
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  if (!canEdit && !canSeeHistory) return null;

  const close = () => {
    setMode(null);
    setError(null);
    setReason("");
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Log actions"><MoreHorizontal /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          {canEdit ? <DropdownMenuItem onSelect={() => setMode("edit")}><Pencil /> Edit</DropdownMenuItem> : null}
          {canSeeHistory ? <DropdownMenuItem onSelect={() => setMode("history")}><History /> History</DropdownMenuItem> : null}
          {canEdit ? <DropdownMenuItem onSelect={() => setMode("delete")} className="text-danger"><Trash2 className="!text-danger" /> Remove</DropdownMenuItem> : null}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={mode === "edit" || mode === "delete"} onOpenChange={(o) => !o && close()}>
        <DialogContent title={mode === "edit" ? "Edit log" : "Remove log"} description="A reason is required and kept in the history.">
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              setError(null);
              start(async () => {
                const res = mode === "edit" ? await updateProductionLog({ id: log.id, pieces, notes, reason }) : await deleteProductionLog(log.id, reason);
                if (!res.ok) return setError(res.fieldErrors ? Object.values(res.fieldErrors)[0] ?? res.error : res.error);
                toast.success(res.message ?? "Saved");
                close();
                router.refresh();
              });
            }}
          >
            {error ? <FormAlert>{error}</FormAlert> : null}
            {mode === "edit" ? (
              <>
                <Field label="Pieces" htmlFor={`e-p-${log.id}`}>
                  <NumberInput id={`e-p-${log.id}`} integer value={pieces} onChange={(e) => setPieces(e.target.value.replace(/\D/g, ""))} />
                </Field>
                <Field label="Note" htmlFor={`e-n-${log.id}`}>
                  <Textarea id={`e-n-${log.id}`} rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
                </Field>
              </>
            ) : null}
            <Field label="Reason" htmlFor={`e-r-${log.id}`} required>
              <Textarea id={`e-r-${log.id}`} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={mode === "edit" ? "Miscounted, recounted the bin" : "Logged on the wrong job"} />
            </Field>
            <Button type="submit" size="lg" className="w-full" variant={mode === "delete" ? "danger" : "primary"} loading={pending}>
              {mode === "edit" ? "Save changes" : "Remove log"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
      {canSeeHistory ? <HistoryDialog table="production_logs" rowId={log.id} open={mode === "history"} onOpenChange={(o) => !o && close()} timezone={timezone} /> : null}
    </>
  );
}
