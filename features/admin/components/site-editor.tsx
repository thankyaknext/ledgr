"use client";
import * as React from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Crosshair } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, NumberInput } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { FormAlert } from "@/components/ui/form-alert";
import { Skeleton } from "@/components/ui/skeleton";
import { useLocate } from "@/features/time-clock/geolocation";
import { saveSite } from "../site-actions";

const SiteMap = dynamic(() => import("./site-map"), { ssr: false, loading: () => <Skeleton className="h-[340px] w-full sm:h-[420px]" /> });

export interface SiteEditorValue {
  id?: string;
  name: string;
  lat: number;
  lng: number;
  radius_m: number;
  max_accuracy_m: number | null;
  shape: "circle" | "square";
  active: boolean;
}

export function SiteEditor({ initial, orgMaxAccuracy }: { initial: SiteEditorValue; orgMaxAccuracy: number }) {
  const router = useRouter();
  const [v, setV] = React.useState(initial);
  const [latText, setLatText] = React.useState(initial.lat.toFixed(6));
  const [lngText, setLngText] = React.useState(initial.lng.toFixed(6));
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  const { state, locate } = useLocate({ targetAccuracyM: 15, maxWaitMs: 20_000 });
  const [lastFix, setLastFix] = React.useState<{ lat: number; lng: number; accuracy: number } | null>(null);

  const move = (lat: number, lng: number) => {
    setV((s) => ({ ...s, lat, lng }));
    setLatText(lat.toFixed(6));
    setLngText(lng.toFixed(6));
  };

  async function useHere() {
    const r = await locate();
    if (r) {
      move(r.lat, r.lng);
      setLastFix({ lat: r.lat, lng: r.lng, accuracy: r.accuracy });
      toast.success(`Pin set to your location (±${Math.round(r.accuracy)} m).`);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setErrors({});
    start(async () => {
      const res = await saveSite({ ...v, lat: latText, lng: lngText });
      if (!res.ok) {
        setError(res.error);
        setErrors(res.fieldErrors ?? {});
        return;
      }
      toast.success(res.message ?? "Saved");
      router.push("/admin/sites");
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]" noValidate>
      <div className="min-w-0 space-y-3">
        <div className="overflow-hidden rounded-lg border border-border">
          <SiteMap lat={v.lat} lng={v.lng} radius={v.radius_m} shape={v.shape} accuracy={lastFix} onMove={move} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="secondary" onClick={useHere} loading={state.status === "locating"}>
            {state.status !== "locating" ? <Crosshair /> : null}
            {state.status === "locating" ? (state.accuracy ? `Locating… ±${Math.round(state.accuracy)} m` : "Locating…") : "Use my current location"}
          </Button>
          <p className="text-xs text-muted">Tap the map or drag the pin to move the centre.</p>
        </div>
        {state.status === "error" ? <FormAlert tone="warning">{state.error.message}</FormAlert> : null}
      </div>

      <div className="space-y-4">
        {error ? <FormAlert>{error}</FormAlert> : null}
        <Field label="Site name" htmlFor="name" error={errors.name} required>
          <Input id="name" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} placeholder="Main Shop" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Latitude" htmlFor="lat" error={errors.lat}>
            <NumberInput id="lat" value={latText} onChange={(e) => setLatText(e.target.value)} onBlur={() => { const n = Number(latText); if (Number.isFinite(n)) setV({ ...v, lat: n }); }} />
          </Field>
          <Field label="Longitude" htmlFor="lng" error={errors.lng}>
            <NumberInput id="lng" value={lngText} onChange={(e) => setLngText(e.target.value)} onBlur={() => { const n = Number(lngText); if (Number.isFinite(n)) setV({ ...v, lng: n }); }} />
          </Field>
        </div>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Shape</legend>
          <div className="grid grid-cols-2 gap-1 rounded-md bg-surface p-1" role="radiogroup" aria-label="Fence shape">
            {(["circle", "square"] as const).map((sh) => (
              <button
                key={sh}
                type="button"
                role="radio"
                aria-checked={v.shape === sh}
                onClick={() => setV({ ...v, shape: sh })}
                className={`h-10 rounded-sm text-sm font-medium ${v.shape === sh ? "bg-canvas shadow-sm" : "text-muted"}`}
              >
                {sh === "circle" ? "Circle" : "Square"}
              </button>
            ))}
          </div>
        </fieldset>
        {(() => {
          // Squares are entered by side length (what people measure); stored as half the side.
          const square = v.shape === "square";
          const shown = square ? v.radius_m * 2 : v.radius_m;
          const setShown = (n: number) => setV({ ...v, radius_m: square ? n / 2 : n });
          return (
            <Field
              label={square ? "Side length" : "Radius"}
              htmlFor="radius"
              hint={square ? `The square is ${shown} × ${shown} m, north-up, centred on the pin.` : "How far from the pin people can clock in."}
              error={errors.radius_m}
            >
              <div className="space-y-2">
                <input
                  type="range"
                  min={square ? 20 : 10}
                  max={square ? 2000 : 1000}
                  step={5}
                  value={Math.min(square ? 2000 : 1000, shown)}
                  onChange={(e) => setShown(Number(e.target.value))}
                  className="h-11 w-full accent-[var(--sl-accent)]"
                  aria-label={square ? "Side length in metres" : "Radius in metres"}
                />
                <NumberInput id="radius" integer unit="m" value={String(shown)} onChange={(e) => setShown(Number(e.target.value.replace(/\D/g, "")) || 0)} />
              </div>
            </Field>
          );
        })()}
        <Field label="Max GPS accuracy" htmlFor="maxacc" hint={`Leave blank to use the organization default (${orgMaxAccuracy} m).`} error={errors.max_accuracy_m}>
          <NumberInput
            id="maxacc"
            integer
            unit="m"
            value={v.max_accuracy_m === null ? "" : String(v.max_accuracy_m)}
            onChange={(e) => setV({ ...v, max_accuracy_m: e.target.value === "" ? null : Number(e.target.value.replace(/\D/g, "")) })}
            placeholder={String(orgMaxAccuracy)}
          />
        </Field>
        <div className="flex min-h-11 items-center justify-between gap-3 rounded-md border border-border px-3">
          <label htmlFor="active" className="text-sm font-medium">Active</label>
          <Switch id="active" checked={v.active} onCheckedChange={(c) => setV({ ...v, active: c })} />
        </div>
        <Button type="submit" size="lg" className="w-full" loading={pending}>Save site</Button>
      </div>
    </form>
  );
}
