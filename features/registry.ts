import type { LucideIcon } from "lucide-react";
import { Slice, Disc3, Boxes, Wrench } from "lucide-react";
import { CHECKLIST_ONLY } from "@/lib/features";

/**
 * Department module registry: the single place departments are registered.
 *
 * To add a department module:
 *   1. Insert a row into public.departments (or add it to app.init_organization).
 *   2. Create features/<key>/ for its components and server actions.
 *   3. Create app/(app)/<key>/page.tsx (and sub-routes).
 *   4. Add an entry below.
 * The sidebar, mobile menu, dashboard quick actions and /log hub all read from here.
 */
export interface DepartmentSection {
  key: string;
  label: string;
  href: string;
  /** Shown greyed out and not clickable (trial mode). */
  disabled?: boolean;
}

export interface DepartmentModule {
  key: string;
  name: string;
  icon: LucideIcon;
  description: string;
  basePath: string;
  /** "active" modules have trackers; "scaffold" modules are being designed. */
  maturity: "active" | "scaffold";
  sections: DepartmentSection[];
  /** Shown on the dashboard and /log hub. The first is the primary log action. */
  quickActions: { label: string; href: string }[];
}

export const DEPARTMENT_MODULES: DepartmentModule[] = [
  {
    key: "saw",
    name: "Saw",
    icon: Slice,
    description: "Raw stock cut for each job.",
    basePath: "/saw",
    maturity: "active",
    sections: [
      { key: "log", label: "Log cuts", href: "/saw" },
      { key: "history", label: "History", href: "/saw/history" },
    ],
    quickActions: [{ label: "Log a cut", href: "/saw" }],
  },
  {
    key: "turning",
    name: "Turning",
    icon: Disc3,
    description: "Pieces, inserts, setups, shims and inspection.",
    basePath: "/turning",
    maturity: "active",
    sections: [
      { key: "pieces", label: "Pieces", href: "/turning" },
      { key: "checklist", label: "Lathes", href: "/turning/checklist" },
      { key: "tools", label: "Tools & inserts", href: "/turning/tools" },
      { key: "setups", label: "Setups", href: "/turning/setups" },
      { key: "shims", label: "Shims", href: "/turning/shims" },
      { key: "inspection", label: "Inspection", href: "/turning/inspection" },
    ],
    quickActions: [
      { label: "Daily checklist", href: "/turning/checklist" },
      { label: "Log pieces", href: "/turning" },
      { label: "Change insert", href: "/turning/tools" },
      { label: "Start setup", href: "/turning/setups/new" },
      { label: "Inspect", href: "/turning/inspection/new" },
    ],
  },
  {
    key: "milling",
    name: "Milling",
    icon: Boxes,
    description: "Milling trackers are being designed. Piece logging works today.",
    basePath: "/milling",
    maturity: "scaffold",
    sections: [{ key: "pieces", label: "Pieces", href: "/milling" }],
    quickActions: [{ label: "Log pieces", href: "/milling" }],
  },
  {
    key: "maintenance",
    name: "Maintenance",
    icon: Wrench,
    description: "Machine maintenance log and history.",
    basePath: "/maintenance",
    maturity: "scaffold",
    sections: [{ key: "log", label: "Maintenance log", href: "/maintenance" }],
    quickActions: [{ label: "Log maintenance", href: "/maintenance" }],
  },
];

/** Trial mode: only Turning → Lathes is on; it moves to the first tab. */
function applyMode(mod: DepartmentModule): DepartmentModule {
  if (!CHECKLIST_ONLY) return mod;
  const sections = mod.sections.map((s) => ({ ...s, disabled: !(mod.key === "turning" && s.key === "checklist") }));
  sections.sort((a, b) => Number(Boolean(a.disabled)) - Number(Boolean(b.disabled)));
  return { ...mod, sections, basePath: mod.key === "turning" ? "/turning/checklist" : mod.basePath };
}

export const MODULES: DepartmentModule[] = DEPARTMENT_MODULES.map(applyMode);

/** Is this department usable at all in the current mode? */
export function isModuleEnabled(key: string): boolean {
  return !CHECKLIST_ONLY || key === "turning";
}

export function getDepartmentModule(key: string): DepartmentModule | undefined {
  return MODULES.find((m) => m.key === key);
}

/** Modules the user can see, in the organization's order. */
export function visibleModules(orgDepartmentKeys: string[], myDepartments: string[]): DepartmentModule[] {
  return orgDepartmentKeys
    .filter((k) => myDepartments.includes(k))
    .map((k) => getDepartmentModule(k))
    .filter((m): m is DepartmentModule => Boolean(m));
}
