import type { Database } from "@/lib/database.types";

export type MachineStatus = Database["public"]["Enums"]["machine_status"];

export const MACHINE_STATUS_LABEL: Record<MachineStatus, string> = {
  active: "Available",
  crashed: "Crashed",
  maintenance: "Down for maintenance",
  down: "Down for maintenance", // legacy value
  retired: "Retired",
};

/** Statuses a user can choose on the shop floor (retire is an admin task). */
export const FLOOR_STATUSES = ["active", "crashed", "maintenance"] as const;

export function isRunnable(status: MachineStatus): boolean {
  return status === "active";
}

/** "L2" before "L10". */
export function naturalCompare(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}
