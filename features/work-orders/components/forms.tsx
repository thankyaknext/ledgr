"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, NativeSelect, NumberInput, Textarea } from "@/components/ui/input";
import { FormAlert } from "@/components/ui/form-alert";
import { Switch } from "@/components/ui/switch";
import { WO_STATUSES, WO_STATUS_LABEL } from "../schema";
import { savePart, saveWorkOrder } from "../actions";

type WO = {
  id?: string;
  number: string;
  customer: string;
  po_number: string;
  due_date: string;
  status: (typeof WO_STATUSES)[number];
  quantity_ordered: string;
  notes: string;
  requires_saw: boolean;
  requires_milling: boolean;
};

export function WorkOrderDialog({ initial, trigger }: { initial?: WO; trigger?: "edit" | "new" }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [v, setV] = React.useState<WO>(initial ?? { number: "", customer: "", po_number: "", due_date: "", status: "open", quantity_ordered: "", notes: "", requires_saw: true, requires_milling: false });
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (o && initial) setV(initial); // current values, not the ones from when the page first loaded
        setOpen(o);
      }}
    >
      <DialogTrigger asChild>
        {trigger === "edit" ? <Button variant="secondary"><Pencil /> Edit</Button> : <Button variant="secondary"><Plus /> New work order</Button>}
      </DialogTrigger>
      <DialogContent title={initial?.id ? `Edit ${initial.number}` : "New work order"}>
        <form
          className="space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const res = await saveWorkOrder(v);
              if (!res.ok) {
                setError(res.error);
                setErrors(res.fieldErrors ?? {});
                return;
              }
              toast.success(res.message ?? "Saved");
              setOpen(false);
              if (!initial?.id) router.push(`/orders/${res.data.id}`);
              router.refresh();
            });
          }}
        >
          {error ? <FormAlert>{error}</FormAlert> : null}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Number" htmlFor="wo-number" error={errors.number} required>
              <Input id="wo-number" value={v.number} onChange={(e) => setV({ ...v, number: e.target.value })} placeholder="WO-24070" />
            </Field>
            <Field label="Quantity ordered" htmlFor="wo-qty" error={errors.quantity_ordered} required>
              <NumberInput id="wo-qty" integer value={v.quantity_ordered} onChange={(e) => setV({ ...v, quantity_ordered: e.target.value.replace(/\D/g, "") })} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Customer" htmlFor="wo-cust">
              <Input id="wo-cust" value={v.customer} onChange={(e) => setV({ ...v, customer: e.target.value })} />
            </Field>
            <Field label="PO #" htmlFor="wo-po" hint="The customer's part order number">
              <Input id="wo-po" value={v.po_number} onChange={(e) => setV({ ...v, po_number: e.target.value })} placeholder="M016328-01" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Due date" htmlFor="wo-due">
              <Input id="wo-due" type="date" value={v.due_date} onChange={(e) => setV({ ...v, due_date: e.target.value })} />
            </Field>
            <Field label="Status" htmlFor="wo-status">
              <NativeSelect id="wo-status" value={v.status} onChange={(e) => setV({ ...v, status: e.target.value as WO["status"] })}>
                {WO_STATUSES.map((s) => <option key={s} value={s}>{WO_STATUS_LABEL[s]}</option>)}
              </NativeSelect>
            </Field>
          </div>
          <Field label="Notes" htmlFor="wo-notes">
            <Textarea id="wo-notes" rows={2} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} />
          </Field>
          <div className="divide-y divide-border rounded-md border border-border px-3">
            <div className="flex min-h-12 items-center justify-between gap-3 py-2">
              <label htmlFor="wo-precut" className="text-sm"><span className="font-medium">Pre-cut material</span><span className="block text-muted">Arrives already cut, so the traveler skips the saw.</span></label>
              <Switch id="wo-precut" checked={!v.requires_saw} onCheckedChange={(c) => setV({ ...v, requires_saw: !c })} />
            </div>
            <div className="flex min-h-12 items-center justify-between gap-3 py-2">
              <label htmlFor="wo-mill" className="text-sm"><span className="font-medium">Goes to milling</span><span className="block text-muted">Adds “Received at milling” to the traveler.</span></label>
              <Switch id="wo-mill" checked={v.requires_milling} onCheckedChange={(c) => setV({ ...v, requires_milling: c })} />
            </div>
          </div>
          <Button type="submit" size="lg" className="w-full" loading={pending}>Save</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type PartV = { id?: string; work_order_id: string; name: string; part_number: string; revision: string; material: string; material_size: string; quantity: string; operations: string };

export function PartDialog({ workOrderId, initial }: { workOrderId: string; initial?: PartV }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [v, setV] = React.useState<PartV>(initial ?? { work_order_id: workOrderId, name: "", part_number: "", revision: "", material: "", material_size: "", quantity: "", operations: "OP1, OP2" });
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [error, setError] = React.useState<string | null>(null);
  const [pending, start] = React.useTransition();
  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (o && initial) setV(initial); // current values, not the ones from when the page first loaded
        setOpen(o);
      }}
    >
      <DialogTrigger asChild>
        {initial?.id ? <Button variant="ghost" size="sm"><Pencil /> Edit</Button> : <Button variant="secondary"><Plus /> Add part</Button>}
      </DialogTrigger>
      <DialogContent title={initial?.id ? `Edit ${initial.part_number}` : "Add part"}>
        <form
          className="space-y-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const res = await savePart(v);
              if (!res.ok) {
                setError(res.error);
                setErrors(res.fieldErrors ?? {});
                return;
              }
              toast.success(res.message ?? "Saved");
              setOpen(false);
              router.refresh();
            });
          }}
        >
          {error ? <FormAlert>{error}</FormAlert> : null}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Part number" htmlFor="p-pn" error={errors.part_number} required>
              <Input id="p-pn" value={v.part_number} onChange={(e) => setV({ ...v, part_number: e.target.value })} />
            </Field>
            <Field label="Revision" htmlFor="p-rev">
              <Input id="p-rev" value={v.revision} onChange={(e) => setV({ ...v, revision: e.target.value })} />
            </Field>
          </div>
          <Field label="Part name" htmlFor="p-name" error={errors.name} required>
            <Input id="p-name" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Material" htmlFor="p-mat">
              <Input id="p-mat" value={v.material} onChange={(e) => setV({ ...v, material: e.target.value })} placeholder="4140 HT" />
            </Field>
            <Field label="Material size" htmlFor="p-size">
              <Input id="p-size" value={v.material_size} onChange={(e) => setV({ ...v, material_size: e.target.value })} placeholder="6.25 RD" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Quantity" htmlFor="p-qty" hint="Blank = work order quantity" error={errors.quantity}>
              <NumberInput id="p-qty" integer value={v.quantity} onChange={(e) => setV({ ...v, quantity: e.target.value.replace(/\D/g, "") })} />
            </Field>
          </div>
          <Field label="Operations" htmlFor="p-ops" hint="In order, separated by commas. Each gets its own piece counter." error={errors.operations}>
            <Input id="p-ops" value={v.operations} onChange={(e) => setV({ ...v, operations: e.target.value })} placeholder="OP1, OP2" />
          </Field>
          <Button type="submit" size="lg" className="w-full" loading={pending}>Save part</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
