"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BadgeCheck, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { acknowledgeMeasurement, approveFirstRun } from "../inspection-actions";

export function AckButton({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  return (
    <Button size="sm" variant="secondary" loading={pending} onClick={() => start(async () => {
      const res = await acknowledgeMeasurement(id);
      if (res.ok) { toast.success(res.message ?? "Done"); router.refresh(); } else toast.error(res.error);
    })}>
      <Check /> Acknowledge
    </Button>
  );
}

export function ApproveButton({ id, disabled }: { id: string; disabled?: boolean }) {
  const router = useRouter();
  const [pending, start] = React.useTransition();
  return (
    <Button disabled={disabled} loading={pending} onClick={() => start(async () => {
      const res = await approveFirstRun(id);
      if (res.ok) { toast.success(res.message ?? "Approved"); router.refresh(); } else toast.error(res.error);
    })}>
      <BadgeCheck /> Approve first run
    </Button>
  );
}
