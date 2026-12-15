import type { LucideIcon } from "lucide-react";
import { ViewTabs } from "@/components/workspace/view-tabs";

/** Route-based tabs. Kept for existing callers; renders the workspace ViewTabs. */
export function LinkTabs({
  items,
  active,
  className,
}: {
  items: { href: string; label: string; key: string; icon?: LucideIcon }[];
  active: string;
  className?: string;
}) {
  return <ViewTabs items={items} active={active} className={className} label="Sections" />;
}
