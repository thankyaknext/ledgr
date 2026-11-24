/**
 * Geofence math. The database (public.clock_punch) is the authority; this
 * mirror exists for UI hints and is tested to match the SQL behaviour.
 */
export type GeofenceMode = "strict" | "lenient";

const EARTH_RADIUS_M = 6_371_008.8;
const toRad = (deg: number) => (deg * Math.PI) / 180;

/** Great-circle distance in metres between two WGS84 points. */
export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(a)));
}

/**
 * strict:  distance + accuracy <= radius  (the whole uncertainty circle is inside)
 * lenient: distance <= radius             (the reported point is inside)
 */
export function insideFence(distanceM: number, accuracyM: number, radiusM: number, mode: GeofenceMode): boolean {
  return mode === "strict" ? distanceM + accuracyM <= radiusM : distanceM <= radiusM;
}

export interface SiteLike {
  id: string;
  name: string;
  lat: number;
  lng: number;
  radius_m: number;
  max_accuracy_m: number | null;
}

export type FenceDecision =
  | { ok: true; site: SiteLike; distanceM: number }
  | { ok: false; reason: "no_sites" | "poor_accuracy" | "outside"; site?: SiteLike; distanceM?: number; message: string };

export function nearestSite<T extends SiteLike>(lat: number, lng: number, sites: T[]): { site: T; distanceM: number } | null {
  let best: { site: T; distanceM: number } | null = null;
  for (const site of sites) {
    const d = haversineMeters(lat, lng, site.lat, site.lng);
    if (!best || d < best.distanceM) best = { site, distanceM: d };
  }
  return best;
}

export function friendlyDistance(m: number): string {
  if (m < 1000) return `${Math.max(10, Math.round(m / 10) * 10)} m`;
  return `${(m / 1000).toFixed(1)} km`;
}

export function evaluateFence(
  reading: { lat: number; lng: number; accuracy: number },
  sites: SiteLike[],
  opts: { mode: GeofenceMode; defaultMaxAccuracyM: number },
): FenceDecision {
  const near = nearestSite(reading.lat, reading.lng, sites);
  if (!near) return { ok: false, reason: "no_sites", message: "No work sites are set up yet. Ask an admin to add one." };
  const { site, distanceM } = near;
  const maxAcc = site.max_accuracy_m ?? opts.defaultMaxAccuracyM;
  if (reading.accuracy > maxAcc) {
    return {
      ok: false,
      reason: "poor_accuracy",
      site,
      distanceM,
      message: `Your location is too imprecise (about ${Math.round(reading.accuracy)} m). Step outside or near a window, wait a few seconds, and try again.`,
    };
  }
  if (!insideFence(distanceM, reading.accuracy, site.radius_m, opts.mode)) {
    const message =
      distanceM > site.radius_m
        ? `You are about ${friendlyDistance(distanceM - site.radius_m)} from ${site.name}. Move closer and try again.`
        : `You are near the edge of ${site.name} and your location is not precise enough (about ${Math.round(reading.accuracy)} m). Move further inside and try again.`;
    return { ok: false, reason: "outside", site, distanceM, message };
  }
  return { ok: true, site, distanceM };
}

/** Offset a point by metres (for tests and the map preview). */
export function offsetMeters(lat: number, lng: number, northM: number, eastM: number): { lat: number; lng: number } {
  const dLat = northM / 111_320;
  const dLng = eastM / (111_320 * Math.cos(toRad(lat)));
  return { lat: lat + dLat, lng: lng + dLng };
}
