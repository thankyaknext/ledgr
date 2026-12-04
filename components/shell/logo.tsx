import Link from "next/link";
import { APP_NAME } from "@/lib/config";
import { cn } from "@/lib/utils";
import { HOME_PATH } from "@/lib/features";

/** Simple geometric mark: a ledger page with a cut line. Own design, not derived from any brand. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-7", className)} aria-hidden>
      <rect x="1" y="1" width="30" height="30" rx="8" fill="var(--sl-accent)" />
      <path d="M10 9h12M10 14h12M10 19h7" stroke="var(--sl-accent-fg)" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="22" cy="21.5" r="3" fill="none" stroke="var(--sl-accent-fg)" strokeWidth="2.2" />
    </svg>
  );
}

export function Logo({ collapsed, compact, href = HOME_PATH }: { collapsed?: boolean; compact?: boolean; href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2 rounded-md font-semibold tracking-tight" aria-label={`${APP_NAME} home`}>
      <LogoMark className={compact ? "size-6" : undefined} />
      {!collapsed && !compact ? <span className="text-[15px]">{APP_NAME}</span> : null}
    </Link>
  );
}
