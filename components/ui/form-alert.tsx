import { AlertCircle, CheckCircle2, Info, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

const tones = {
  error: { cls: "border-chip-red-bd bg-chip-red-bg text-chip-red-fg", Icon: AlertCircle },
  success: { cls: "border-chip-green-bd bg-chip-green-bg text-chip-green-fg", Icon: CheckCircle2 },
  warning: { cls: "border-chip-yellow-bd bg-chip-yellow-bg text-chip-yellow-fg", Icon: TriangleAlert },
  info: { cls: "border-chip-teal-bd bg-chip-teal-bg text-chip-teal-fg", Icon: Info },
} as const;

export function FormAlert({ tone = "error", children, className, title }: { tone?: keyof typeof tones; children: React.ReactNode; className?: string; title?: string }) {
  const { cls, Icon } = tones[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("flex gap-2.5 rounded-md border px-3 py-2.5 text-sm", cls, className)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0">
        {title ? <div className="font-semibold">{title}</div> : null}
        <div className={cn(title ? "mt-0.5 text-text/80" : "")}>{children}</div>
      </div>
    </div>
  );
}
