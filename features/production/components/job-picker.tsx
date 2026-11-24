"use client";
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Clock3, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { inputClass } from "@/components/ui/input";
import { searchJobs } from "../job-actions";
import type { JobOption } from "../queries";

function useDebounced<T>(value: T, ms = 180): T {
  const [v, setV] = React.useState(value);
  React.useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function jobLabel(j: JobOption): string {
  return `${j.workOrderNumber} · ${j.partNumber}`;
}

/**
 * Search-as-you-type work order + part picker. Recent jobs show first,
 * matches come from the server (RLS-scoped). Keyboard: ↑ ↓ Enter Esc.
 */
export function JobPicker({
  id,
  value,
  onChange,
  recent,
  includeClosed = false,
  error,
  placeholder = "Search work order, part number or name",
}: {
  id: string;
  value: JobOption | null;
  onChange: (job: JobOption | null) => void;
  recent: JobOption[];
  includeClosed?: boolean;
  error?: string;
  placeholder?: string;
}) {
  const [query, setQuery] = React.useState("");
  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState(0);
  const debounced = useDebounced(query);
  const listId = `${id}-list`;
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const { data: results = [], isFetching } = useQuery({
    queryKey: ["jobs", debounced, includeClosed],
    queryFn: () => searchJobs(debounced, includeClosed),
    enabled: open,
    staleTime: 60_000,
  });

  const options: { job: JobOption; recent: boolean }[] = React.useMemo(() => {
    const q = debounced.trim().toLowerCase();
    const rec = recent
      .filter((r) => !q || `${r.workOrderNumber} ${r.partNumber} ${r.partName} ${r.customer ?? ""}`.toLowerCase().includes(q))
      .map((job) => ({ job, recent: true }));
    const seen = new Set(rec.map((r) => r.job.partId));
    return [...rec, ...results.filter((r) => !seen.has(r.partId)).map((job) => ({ job, recent: false }))];
  }, [recent, results, debounced]);

  React.useEffect(() => setActive(0), [debounced]);
  React.useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const choose = (job: JobOption) => {
    onChange(job);
    setQuery("");
    setOpen(false);
  };

  if (value && !open) {
    return (
      <div className="flex gap-2">
        <button
          type="button"
          id={id}
          onClick={() => {
            setOpen(true);
            requestAnimationFrame(() => inputRef.current?.focus());
          }}
          className={cn(inputClass, "flex h-auto min-h-12 flex-1 items-center justify-between gap-2 py-2 text-left")}
          aria-label={`Job: ${jobLabel(value)}. Change`}
        >
          <span className="min-w-0">
            <span className="block truncate font-medium">{value.workOrderNumber} <span className="text-muted">·</span> {value.partNumber}</span>
            <span className="block truncate text-xs text-muted">{value.partName}{value.customer ? ` · ${value.customer}` : ""}</span>
          </span>
          <span className="text-xs font-medium text-accent">Change</span>
        </button>
        <button type="button" onClick={() => onChange(null)} className="flex size-12 shrink-0 items-center justify-center rounded-md border border-border-strong text-muted hover:bg-surface" aria-label="Clear job">
          <X className="size-4" />
        </button>
      </div>
    );
  }

  return (
    <div ref={wrapRef} className="relative">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
        <input
          ref={inputRef}
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && options[active] ? `${id}-opt-${active}` : undefined}
          aria-invalid={error ? true : undefined}
          autoComplete="off"
          className={cn(inputClass, "h-12 pl-9")}
          placeholder={placeholder}
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setOpen(true);
              setActive((a) => Math.min(options.length - 1, a + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(0, a - 1));
            } else if (e.key === "Enter" && open && options[active]) {
              e.preventDefault();
              choose(options[active]!.job);
            } else if (e.key === "Escape") {
              setOpen(false);
            }
          }}
        />
      </div>
      {open ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-40 mt-1 max-h-80 w-full overflow-y-auto rounded-md border border-border bg-canvas p-1 shadow-pop scrollbar-thin"
        >
          {options.length === 0 ? (
            <li className="px-3 py-3 text-sm text-muted">{isFetching ? "Searching…" : "No open jobs match. Check the number or ask your supervisor."}</li>
          ) : (
            options.map((o, i) => (
              <li
                key={o.job.partId}
                id={`${id}-opt-${i}`}
                role="option"
                aria-selected={i === active}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(o.job)}
                className={cn("flex min-h-12 cursor-pointer items-center gap-2.5 rounded-sm px-2.5 py-2", i === active && "bg-surface-2")}
              >
                {o.recent ? <Clock3 className="size-4 shrink-0 text-muted" aria-label="Recent" /> : <span className="size-4 shrink-0" />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{o.job.workOrderNumber} <span className="text-muted">·</span> {o.job.partNumber}</span>
                  <span className="block truncate text-xs text-muted">{o.job.partName}{o.job.customer ? ` · ${o.job.customer}` : ""}</span>
                </span>
                {value?.partId === o.job.partId ? <Check className="size-4 text-accent" aria-hidden /> : null}
              </li>
            ))
          )}
        </ul>
      ) : null}
      {!open && recent.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Recent jobs">
          {recent.slice(0, 4).map((r) => (
            <button key={r.partId} type="button" onClick={() => choose(r)} className="h-9 rounded-md border border-border bg-surface px-2.5 text-xs font-medium hover:bg-surface-2">
              {jobLabel(r)}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
