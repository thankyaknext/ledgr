import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

/** Client-generated key that makes inserts safe to retry (double taps, flaky Wi-Fi). */
export function newIdempotencyKey(): string {
  return crypto.randomUUID();
}

export function initials(name: string | null | undefined, email?: string | null): string {
  const source = (name && name.trim()) || email || "?";
  const parts = source.split(/[\s@._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts[1]?.[0] ?? "")).toUpperCase();
}
