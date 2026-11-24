"use client";
import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Download, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect } from "@/components/ui/input";
import type { JobOption } from "../queries";
import { JobPicker } from "./job-picker";

export function LogFilters({
  machines,
  people,
  selectedJob,
  exportHref,
  department,
}: {
  machines: { id: string; name: string }[];
  people: { id: string; name: string }[] | null;
  selectedJob: JobOption | null;
  exportHref: string;
  department?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  const [open, setOpen] = React.useState(Boolean(sp.toString()));
  const set = (k: string, v: string | null) => {
    const next = new URLSearchParams(sp.toString());
    if (v) next.set(k, v);
    else next.delete(k);
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  };
  const active = ["wo", "part", "machine", "user", "from", "to"].filter((k) => sp.get(k)).length;

  return (
    <div className="mb-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" size="sm" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          <SlidersHorizontal /> Filters{active ? ` (${active})` : ""}
        </Button>
        {active ? (
          <Button variant="ghost" size="sm" onClick={() => router.replace(pathname, { scroll: false })}>
            <X /> Clear
          </Button>
        ) : null}
        <Button variant="ghost" size="sm" asChild className="ml-auto">
          <a href={`${exportHref}${exportHref.includes("?") ? "&" : "?"}${sp.toString()}${department ? `&dept=${department}` : ""}`}><Download /> Export CSV</a>
        </Button>
      </div>
      {open ? (
        <div className="mt-3 grid gap-3 rounded-lg border border-border bg-surface p-3 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Work order / part" htmlFor="f-job" className="sm:col-span-2 lg:col-span-1">
            <JobPicker
              id="f-job"
              value={selectedJob}
              includeClosed
              recent={[]}
              onChange={(j) => {
                const next = new URLSearchParams(sp.toString());
                if (j) {
                  next.set("part", j.partId);
                  next.set("wo", j.workOrderId);
                } else {
                  next.delete("part");
                  next.delete("wo");
                }
                router.replace(`${pathname}?${next.toString()}`, { scroll: false });
              }}
            />
          </Field>
          <Field label="Machine" htmlFor="f-machine">
            <NativeSelect id="f-machine" value={sp.get("machine") ?? ""} onChange={(e) => set("machine", e.target.value || null)}>
              <option value="">All machines</option>
              {machines.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </NativeSelect>
          </Field>
          {people ? (
            <Field label="Operator" htmlFor="f-user">
              <NativeSelect id="f-user" value={sp.get("user") ?? ""} onChange={(e) => set("user", e.target.value || null)}>
                <option value="">Everyone</option>
                {people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </NativeSelect>
            </Field>
          ) : null}
          <Field label="From" htmlFor="f-from">
            <Input id="f-from" type="date" value={sp.get("from") ?? ""} onChange={(e) => set("from", e.target.value || null)} />
          </Field>
          <Field label="To" htmlFor="f-to">
            <Input id="f-to" type="date" value={sp.get("to") ?? ""} onChange={(e) => set("to", e.target.value || null)} />
          </Field>
        </div>
      ) : null}
    </div>
  );
}
