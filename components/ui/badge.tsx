import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

/**
 * Legacy tone names mapped onto the chip palette (see lib/chips.ts and
 * components/workspace/chip.tsx). New code should prefer <Chip>/<StatusChip>.
 */
const badgeVariants = cva(
  "inline-flex h-6 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 text-xs font-medium [&_svg]:size-3",
  {
    variants: {
      tone: {
        neutral: "border-chip-gray-bd bg-chip-gray-bg text-chip-gray-fg",
        accent: "border-chip-teal-bd bg-chip-teal-bg text-chip-teal-fg",
        success: "border-chip-green-bd bg-chip-green-bg text-chip-green-fg",
        warning: "border-chip-yellow-bd bg-chip-yellow-bg text-chip-yellow-fg",
        danger: "border-chip-red-bd bg-chip-red-bg text-chip-red-fg",
        outline: "border-border-strong bg-canvas text-muted",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);

export function Badge({
  className,
  tone,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
