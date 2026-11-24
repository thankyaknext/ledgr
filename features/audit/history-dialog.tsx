"use client";
import * as React from "react";
import { History } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { getHistory, type HistoryItem } from "./actions";

const ACTION_LABEL: Record<string, string> = { UPDATE: "Edited", DELETE: "Deleted", SOFT_DELETE: "Removed", INSERT: "Created" };

function show(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

export function HistoryDialog({ table, rowId, open, onOpenChange, timezone }: { table: string; rowId: string; open: boolean; onOpenChange: (o: boolean) => void; timezone: string }) {
  const [items, setItems] = React.useState<HistoryItem[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!open) return;
    setItems(null);
    getHistory(table, rowId).then((r) => ("error" in r ? setError(r.error) : setItems(r)));
  }, [open, table, rowId]);
  const fmt = new Intl.DateTimeFormat("en-CA", { dateStyle: "medium", timeStyle: "short", timeZone: timezone });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Edit history" description="Every change keeps who, when, the old value and the new value." side="right">
        {error ? <p className="text-sm text-danger">{error}</p> : null}
        {!items && !error ? <div className="space-y-2"><Skeleton className="h-16" /><Skeleton className="h-16" /></div> : null}
        {items && items.length === 0 ? (
          <div className="flex flex-col items-center py-10 text-center text-sm text-muted">
            <History className="mb-2 size-5" aria-hidden /> No edits. This is the original entry.
          </div>
        ) : null}
        <ol className="space-y-3">
          {items?.map((h) => (
            <li key={h.id} className="rounded-md border border-border p-3 text-sm">
              <div className="flex justify-between gap-2">
                <span className="font-medium">{ACTION_LABEL[h.action] ?? h.action} by {h.actor}</span>
                <span className="text-xs text-muted">{fmt.format(new Date(h.at))}</span>
              </div>
              {h.reason ? <div className="mt-1 text-muted">Reason: {h.reason}</div> : null}
              {h.changes.length > 0 ? (
                <dl className="mt-2 space-y-1">
                  {h.changes.map((c) => (
                    <div key={c.field} className="grid grid-cols-[120px_1fr] gap-2 text-xs">
                      <dt className="text-muted">{c.field.replace(/_/g, " ")}</dt>
                      <dd className="min-w-0 break-words tabular"><span className="text-danger line-through">{show(c.from)}</span> → <span className="text-success">{show(c.to)}</span></dd>
                    </div>
                  ))}
                </dl>
              ) : null}
            </li>
          ))}
        </ol>
      </DialogContent>
    </Dialog>
  );
}
