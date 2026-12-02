'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export interface Fix {
  lat: number;
  lng: number;
  accuracyM?: number;
}

const SEND_EVERY_MS = 15_000;
const SEND_AFTER_M = 40;
const HEARTBEAT_MS = 60_000;

const metres = (a: Fix, b: Fix) => {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

const geoError = (e: GeolocationPositionError) =>
  e.code === e.PERMISSION_DENIED
    ? 'Location is not allowed for this site. Allow it in the browser (the icon left of the address → Permissions → Location), then try again.'
    : 'Could not get your location. Turn on your phone’s location (GPS) and try again.';

/**
 * Shares the phone's location while `start` is on: every 15 s when moving (or after 40 m), and
 * at least every minute when standing still. `send` delivers each fix; if it throws, sharing stops.
 */
export function useLiveShare(send: (fix: Fix) => Promise<unknown>) {
  const [sharing, setSharing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSent, setLastSent] = useState<number | null>(null);
  const watchId = useRef<number | null>(null);
  const latest = useRef<Fix | null>(null);
  const sent = useRef<{ at: number; fix: Fix } | null>(null);
  const sendRef = useRef(send);
  sendRef.current = send;

  const stop = useCallback(() => {
    if (watchId.current !== null && typeof navigator !== 'undefined') navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
    setSharing(false);
  }, []);

  const push = useCallback(
    async (fix: Fix) => {
      sent.current = { at: Date.now(), fix };
      try {
        await sendRef.current(fix);
        setLastSent(Date.now());
      } catch (err) {
        setError((err as Error).message);
        stop();
      }
    },
    [stop],
  );

  const start = useCallback(() => {
    setError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) return setError('This device cannot share its location.');
    if (watchId.current !== null) return;
    setSharing(true);
    watchId.current = navigator.geolocation.watchPosition(
      (p) => {
        const fix = { lat: p.coords.latitude, lng: p.coords.longitude, accuracyM: Math.round(p.coords.accuracy) };
        latest.current = fix;
        const last = sent.current;
        if (!last || Date.now() - last.at >= SEND_EVERY_MS || metres(last.fix, fix) >= SEND_AFTER_M) void push(fix);
      },
      (e) => {
        setError(geoError(e));
        stop();
      },
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 20_000 },
    );
  }, [push, stop]);

  useEffect(() => {
    if (!sharing) return;
    const t = setInterval(() => {
      const fix = latest.current;
      if (fix && (!sent.current || Date.now() - sent.current.at >= HEARTBEAT_MS - 1000)) void push(fix);
    }, HEARTBEAT_MS);
    return () => clearInterval(t);
  }, [sharing, push]);

  useEffect(() => stop, [stop]);

  return { sharing, error, lastSent, start, stop };
}
