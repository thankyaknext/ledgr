"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect, NumberInput, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { FormAlert } from "@/components/ui/form-alert";
import { TOOL_OPS, TOOL_OP_LABEL } from "@/features/turning/schema";
import { saveTool } from "@/features/turning/tool-actions";
import { saveMachine } from "../machine-actions";

type Result = { ok: true; message?: string } | { ok: false; error: string; fieldErrors?: Record<string, string> };

function useSave(onDone: () => void) {
  const router = useRouter();
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  const run = (fn: () => Promise<Result>) =>
    start(async () => {
      const res = await fn();
      if (!res.ok) {
        setError(res.error);
        setErrors(res.fieldErrors ?? {});
        return;
      }
      toast.success(res.message ?? "Saved");
      onDone();
      router.refresh();
    });
  return { errors, error, pending, run };
}

export interface MachineV { id?: string; name: string; department: string; machine_type: string; status: "active" | "crashed" | "maintenance" | "retired"; notes: string }

export function MachineDialog({ initial, departments }: { initial?: MachineV; departments: { key: string; name: string }[] }) {
  const [open, setOpen] = React.useState(false);
  const [v, setV] = React.useState<MachineV>(initial ?? { name: "", department: departments[0]?.key ?? "", machine_type: "", status: "active", notes: "" });
  const s = useSave(() => setOpen(false));
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{initial ? <Button variant="ghost" size="sm"><Pencil /> Edit</Button> : <Button><Plus /> Add machine</Button>}</DialogTrigger>
      <DialogContent title={initial ? `Edit ${initial.name}` : "Add machine"}>
        <form className="space-y-4" noValidate onSubmit={(e) => { e.preventDefault(); s.run(() => saveMachine(v)); }}>
          {s.error ? <FormAlert>{s.error}</FormAlert> : null}
          <Field label="Name" htmlFor="m-name" error={s.errors.name} required>
            <Input id="m-name" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} placeholder="Lathe 4" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Department" htmlFor="m-dept">
              <NativeSelect id="m-dept" value={v.department} onChange={(e) => setV({ ...v, department: e.target.value })}>
                {departments.map((d) => <option key={d.key} value={d.key}>{d.name}</option>)}
              </NativeSelect>
            </Field>
            <Field label="Status" htmlFor="m-status">
              <NativeSelect id="m-status" value={v.status} onChange={(e) => setV({ ...v, status: e.target.value as MachineV["status"] })}>
                <option value="active">Available</option><option value="crashed">Crashed</option><option value="maintenance">Down for maintenance</option><option value="retired">Retired</option>
              </NativeSelect>
            </Field>
          </div>
          <Field label="Type" htmlFor="m-type"><Input id="m-type" value={v.machine_type} onChange={(e) => setV({ ...v, machine_type: e.target.value })} placeholder="CNC lathe, 8 in chuck" /></Field>
          <Field label="Notes" htmlFor="m-notes"><Textarea id="m-notes" rows={2} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} /></Field>
          <Button type="submit" size="lg" className="w-full" loading={s.pending}>Save machine</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export interface ToolV {
  id?: string; machine_id: string; station: string; description: string; holder: string; operation: (typeof TOOL_OPS)[number];
  default_insert: string; edges_per_insert: string; expected_life_pieces: string; active: boolean;
}

export function ToolDialog({ initial, machines }: { initial?: ToolV; machines: { id: string; name: string }[] }) {
  const [open, setOpen] = React.useState(false);
  const [v, setV] = React.useState<ToolV>(initial ?? { machine_id: machines[0]?.id ?? "", station: "", description: "", holder: "", operation: "od_rough", default_insert: "", edges_per_insert: "1", expected_life_pieces: "", active: true });
  const s = useSave(() => setOpen(false));
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{initial ? <Button variant="ghost" size="sm"><Pencil /> Edit</Button> : <Button><Plus /> Add tool</Button>}</DialogTrigger>
      <DialogContent title={initial ? `Edit ${initial.station}` : "Add tool"}>
        <form className="space-y-4" noValidate onSubmit={(e) => { e.preventDefault(); s.run(() => saveTool(v)); }}>
          {s.error ? <FormAlert>{s.error}</FormAlert> : null}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Machine" htmlFor="t-machine">
              <NativeSelect id="t-machine" value={v.machine_id} onChange={(e) => setV({ ...v, machine_id: e.target.value })}>
                <option value="">Any machine</option>
                {machines.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </NativeSelect>
            </Field>
            <Field label="Station / tool no." htmlFor="t-station" error={s.errors.station} required>
              <Input id="t-station" value={v.station} onChange={(e) => setV({ ...v, station: e.target.value })} placeholder="T01" />
            </Field>
          </div>
          <Field label="Description" htmlFor="t-desc" error={s.errors.description} required>
            <Input id="t-desc" value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} placeholder="OD rough 80°" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Operation" htmlFor="t-op">
              <NativeSelect id="t-op" value={v.operation} onChange={(e) => setV({ ...v, operation: e.target.value as ToolV["operation"] })}>
                {TOOL_OPS.map((o) => <option key={o} value={o}>{TOOL_OP_LABEL[o]}</option>)}
              </NativeSelect>
            </Field>
            <Field label="Holder" htmlFor="t-holder"><Input id="t-holder" value={v.holder} onChange={(e) => setV({ ...v, holder: e.target.value })} /></Field>
            <Field label="Default insert" htmlFor="t-ins"><Input id="t-ins" value={v.default_insert} onChange={(e) => setV({ ...v, default_insert: e.target.value })} placeholder="CNMG 432" /></Field>
            <Field label="Edges per insert" htmlFor="t-edges"><NumberInput id="t-edges" integer value={v.edges_per_insert} onChange={(e) => setV({ ...v, edges_per_insert: e.target.value.replace(/\D/g, "") })} /></Field>
          </div>
          <Field label="Expected life per edge" htmlFor="t-life" hint="Pieces. Tools turn amber at 80% and red at 100%." error={s.errors.expected_life_pieces}>
            <NumberInput id="t-life" integer unit="pcs" value={v.expected_life_pieces} onChange={(e) => setV({ ...v, expected_life_pieces: e.target.value.replace(/\D/g, "") })} />
          </Field>
          <div className="flex min-h-11 items-center justify-between rounded-md border border-border px-3">
            <label htmlFor="t-active" className="text-sm font-medium">Active</label>
            <Switch id="t-active" checked={v.active} onCheckedChange={(c) => setV({ ...v, active: c })} />
          </div>
          <Button type="submit" size="lg" className="w-full" loading={s.pending}>Save tool</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
