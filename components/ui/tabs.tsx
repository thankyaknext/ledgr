import Link from "next/link";
import { cn } from "@/lib/utils";

/** Route-based tabs (server-friendly). */
export function LinkTabs({
  items,
  active,
  className,
}: {
  items: { href: string; label: string; key: string; disabled?: boolean }[];
  active: string;
  className?: string;
}) {
  return (
    <nav aria-label="Sections" className={cn("-mx-4 mb-6 overflow-x-auto border-b border-border px-4 scrollbar-thin sm:mx-0 sm:px-0", className)}>
      <ul className="flex min-w-max gap-1">
        {items.map((it) => {
          const isActive = it.key === active;
          if (it.disabled) {
            return (
              <li key={it.key}>
                <span
                  aria-disabled="true"
                  title="Not in this trial version"
                  className="-mb-px inline-flex h-11 cursor-not-allowed items-center border-b-2 border-transparent px-3 text-sm font-medium text-subtle opacity-60"
                >
                  {it.label}
                </span>
              </li>
            );
          }
          return (
            <li key={it.key}>
              <Link
                href={it.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "-mb-px inline-flex h-11 items-center border-b-2 px-3 text-sm font-medium transition-colors",
                  isActive ? "border-accent text-text" : "border-transparent text-muted hover:text-text",
                )}
              >
                {it.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
