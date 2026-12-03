"use client";
import * as React from "react";

export interface Reading {
  lat: number;
  lng: number;
  accuracy: number;
  altitude: number | null;
  altitudeAccuracy: number | null;
  heading: number | null;
  speed: number | null;
  timestamp: number;
}

export type LocateError =
  | { code: "insecure"; message: string }
  | { code: "unsupported"; message: string }
  | { code: "denied"; message: string }
  | { code: "unavailable"; message: string }
  | { code: "timeout"; message: string };

export type LocateState =
  | { status: "idle" }
  | { status: "locating"; accuracy: number | null; elapsedMs: number }
  | { status: "ready"; reading: Reading }
  | { status: "error"; error: LocateError };

const ERRORS: Record<LocateError["code"], string> = {
  insecure: "Location only works on a secure (https) connection. Open the app from its https address.",
  unsupported: "This browser cannot share location. Try Safari on iPhone or Chrome on Android.",
  denied: "Location permission is turned off for this site.",
  unavailable: "Your device could not find its location. Turn on Location / GPS, step near a window or outside, and try again.",
  timeout: "Finding your location took too long. Step near a window or outside and try again.",
};

function toReading(p: GeolocationPosition): Reading {
  return {
    lat: p.coords.latitude,
    lng: p.coords.longitude,
    accuracy: p.coords.accuracy,
    altitude: p.coords.altitude,
    altitudeAccuracy: p.coords.altitudeAccuracy,
    heading: p.coords.heading !== null && Number.isNaN(p.coords.heading) ? null : p.coords.heading,
    speed: p.coords.speed,
    timestamp: p.timestamp,
  };
}

/**
 * One-shot, fresh, high-accuracy location. Watches briefly so the reading can
 * improve, and resolves as soon as accuracy is good enough (or with the best
 * reading at the deadline). No background tracking: the watch is always cleared.
 */
export function useLocate(opts: { targetAccuracyM: number; maxWaitMs?: number }) {
  const { targetAccuracyM, maxWaitMs = 15_000 } = opts;
  const [state, setState] = React.useState<LocateState>({ status: "idle" });
  const cleanup = React.useRef<(() => void) | null>(null);

  React.useEffect(() => () => cleanup.current?.(), []);

  const locate = React.useCallback((): Promise<Reading | null> => {
    cleanup.current?.();
    if (typeof window === "undefined") return Promise.resolve(null);
    if (!window.isSecureContext) {
      setState({ status: "error", error: { code: "insecure", message: ERRORS.insecure } });
      return Promise.resolve(null);
    }
    if (!("geolocation" in navigator)) {
      setState({ status: "error", error: { code: "unsupported", message: ERRORS.unsupported } });
      return Promise.resolve(null);
    }
    const started = Date.now();
    setState({ status: "locating", accuracy: null, elapsedMs: 0 });

    return new Promise<Reading | null>((resolve) => {
      let best: Reading | null = null;
      let lastImprovedAt = Date.now();
      let done = false;
      const finish = (r: Reading | null, err?: LocateError) => {
        if (done) return;
        done = true;
        navigator.geolocation.clearWatch(watchId);
        clearTimeout(deadline);
        clearInterval(ticker);
        cleanup.current = null;
        if (r) setState({ status: "ready", reading: r });
        else setState({ status: "error", error: err ?? { code: "timeout", message: ERRORS.timeout } });
        resolve(r);
      };
      const watchId = navigator.geolocation.watchPosition(
        (pos) => {
          const r = toReading(pos);
          if (!best || r.accuracy < best.accuracy * 0.9) lastImprovedAt = Date.now();
          if (!best || r.accuracy < best.accuracy) best = r;
          setState({ status: "locating", accuracy: best.accuracy, elapsedMs: Date.now() - started });
          if (r.accuracy <= targetAccuracyM) finish(r);
        },
        (err) => {
          if (err.code === err.PERMISSION_DENIED) finish(null, { code: "denied", message: ERRORS.denied });
          else if (err.code === err.POSITION_UNAVAILABLE && !best) finish(null, { code: "unavailable", message: ERRORS.unavailable });
          else if (err.code === err.TIMEOUT && !best) finish(null, { code: "timeout", message: ERRORS.timeout });
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: maxWaitMs },
      );
      const ticker = setInterval(() => {
        setState((s) => (s.status === "locating" ? { ...s, elapsedMs: Date.now() - started } : s));
        // Stop waiting once the reading has stopped improving (computers and indoor phones plateau);
        // the server decides whether it is good enough.
        if (best && Date.now() - started > 5000 && Date.now() - lastImprovedAt > 3500) finish(best);
      }, 500);
      const deadline = setTimeout(() => finish(best), maxWaitMs);
      cleanup.current = () => finish(best);
    });
  }, [targetAccuracyM, maxWaitMs]);

  const reset = React.useCallback(() => setState({ status: "idle" }), []);
  return { state, locate, reset };
}

const DEVICE_KEY = "sl.device.id";

/**
 * Stable per-browser identifier (random, stored locally). It is hashed with a
 * server-side salt before storage. Clearing site data creates a new one, which
 * shows up as an unregistered device for supervisors.
 */
export function getDeviceId(): string {
  try {
    let id = window.localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = crypto.randomUUID();
      window.localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return "no-storage";
  }
}
