/**
 * App mode: which parts of ShopLedger are switched on.
 *
 *   full       everything
 *   checklist  trial: only Turning → Lathes (daily machine checklist and the
 *              lathe board), plus Account and the Admin pages for admins.
 *              Everything else is shown greyed out and its addresses redirect
 *              to the Lathes page.
 *
 * Override per deployment with NEXT_PUBLIC_SHOPLEDGER_MODE (it is read at build
 * time). The default below is the one thing that differs between the live
 * branch (checklist) and the experimental branch (full).
 */
export type AppMode = "full" | "checklist";

const DEFAULT_MODE: AppMode = "checklist"; // live trial branch; the experimental branch uses "full"

const fromEnv = process.env.NEXT_PUBLIC_SHOPLEDGER_MODE;
export const APP_MODE: AppMode = fromEnv === "full" || fromEnv === "checklist" ? fromEnv : DEFAULT_MODE;

export const CHECKLIST_ONLY = APP_MODE === "checklist";

/** Where signed-in people land. */
export const HOME_PATH = CHECKLIST_ONLY ? "/turning/checklist" : "/dashboard";

export const DISABLED_HINT = "Not in this trial version";

/** Paths that stay usable in checklist mode (prefix match). Admin pages still check the admin role themselves. */
const CHECKLIST_MODE_PATHS = ["/turning/checklist", "/account", "/admin", "/no-access", "/reset-password", "/auth/"];

export function isPathEnabled(pathname: string): boolean {
  if (!CHECKLIST_ONLY) return true;
  return CHECKLIST_MODE_PATHS.some((p) => pathname === p || pathname.startsWith(p.endsWith("/") ? p : `${p}/`));
}
