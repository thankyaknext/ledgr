import Link from "next/link";
import { APP_NAME } from "@/lib/config";
import { cn } from "@/lib/utils";

/**
 * LDGR mark: a rounded teal tile holding three ledger rules that step down
 * like a stack of cut stock, with a turned "notch" on the last one. Own design.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-7", className)} aria-hidden>
      <rect x="1" y="1" width="30" height="30" rx="9" fill="var(--sl-accent)" />
      <path d="M9 10h14M9 16h10M9 22h6" stroke="var(--sl-accent-fg)" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M19.5 22a2.75 2.75 0 1 0 5.5 0" fill="none" stroke="var(--sl-accent-fg)" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ collapsed, compact, href = "/dashboard" }: { collapsed?: boolean; compact?: boolean; href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2 rounded-md font-bold tracking-tight" aria-label={`${APP_NAME} home`}>
      <LogoMark className={compact ? "size-6" : undefined} />
      {!collapsed && !compact ? <span className="text-base tracking-[0.08em]">{APP_NAME}</span> : null}
    </Link>
  );
}
