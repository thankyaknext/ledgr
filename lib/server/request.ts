import "server-only";
import { headers } from "next/headers";
import { createHash } from "node:crypto";

/** Best-effort client IP (Vercel/most proxies set x-forwarded-for). */
export async function clientIp(): Promise<string | null> {
  const h = await headers();
  const fwd = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = fwd || h.get("x-real-ip") || null;
  if (!ip) return null;
  // Basic sanity: IPv4 or IPv6 characters only.
  return /^[0-9a-fA-F:.]+$/.test(ip) ? ip : null;
}

export async function clientUserAgent(): Promise<string> {
  const h = await headers();
  return (h.get("user-agent") ?? "unknown").slice(0, 400);
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

/** Salted hash so raw device identifiers are never stored. */
export function hashDeviceId(raw: string): string {
  const salt = process.env.DEVICE_HASH_SALT ?? "shopledger-dev-salt";
  return sha256(`${salt}:${raw}`);
}
