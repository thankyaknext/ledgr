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

export type SiteShape = "circle" | "square";

export interface SiteLike {
  id: string;
  name: string;
  lat: number;
  lng: number;
  /** Circle: radius. Square: half the side (centre to edge), north-up. */
  radius_m: number;
  max_accuracy_m: number | null;
  shape?: SiteShape;
}

/** North/east offset in metres of a point from a centre (local flat-earth, fine within a few km). */
export function localOffset(lat: number, lng: number, clat: number, clng: number): { north: number; east: number } {
  return {
    north: EARTH_RADIUS_M * toRad(lat - clat),
    east: EARTH_RADIUS_M * toRad(lng - clng) * Math.cos(toRad(clat)),
  };
}

/** Distance measure that matters for the shape: circle = distance; square = larger of |north|, |east|. */
export function siteReach(lat: number, lng: number, site: Pick<SiteLike, "lat" | "lng" | "shape">): number {
  if (site.shape === "square") {
    const o = localOffset(lat, lng, site.lat, site.lng);
    return Math.max(Math.abs(o.north), Math.abs(o.east));
  }
  return haversineMeters(lat, lng, site.lat, site.lng);
}

/** Signed distance to the fence edge: negative inside, positive = metres to walk. Mirrors app.site_gap_m. */
export function siteGap(lat: number, lng: number, site: Pick<SiteLike, "lat" | "lng" | "shape" | "radius_m">): number {
  if (site.shape === "square") {
    const reach = siteReach(lat, lng, site);
    if (reach <= site.radius_m) return reach - site.radius_m;
    const o = localOffset(lat, lng, site.lat, site.lng);
    return Math.hypot(Math.max(Math.abs(o.north) - site.radius_m, 0), Math.max(Math.abs(o.east) - site.radius_m, 0));
  }
  return haversineMeters(lat, lng, site.lat, site.lng) - site.radius_m;
}

export type FenceDecision =
  | { ok: true; site: SiteLike; distanceM: number }
  | { ok: false; reason: "no_sites" | "poor_accuracy" | "outside"; site?: SiteLike; distanceM?: number; message: string };

/** The site the reading is deepest inside, or closest to (smallest edge gap). */
export function bestSite<T extends SiteLike>(lat: number, lng: number, sites: T[]): { site: T; gapM: number } | null {
  let best: { site: T; gapM: number } | null = null;
  for (const site of sites) {
    const g = siteGap(lat, lng, site);
    if (!best || g < best.gapM) best = { site, gapM: g };
  }
  return best;
}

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
  const best = bestSite(reading.lat, reading.lng, sites);
  if (!best) return { ok: false, reason: "no_sites", message: "No work sites are set up yet. Ask an admin to add one." };
  const { site, gapM } = best;
  const distanceM = haversineMeters(reading.lat, reading.lng, site.lat, site.lng);
  const reach = siteReach(reading.lat, reading.lng, site);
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
  if (!insideFence(reach, reading.accuracy, site.radius_m, opts.mode)) {
    const message =
      gapM > 0
        ? `You are about ${friendlyDistance(gapM)} from ${site.name}. Move closer and try again.`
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
