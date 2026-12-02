'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '@/lib/api';
import { deliveryService, type LiveLocation } from '@/services/delivery.service';
import type { PartnerProfile } from '@/types';

/** Send the location at most this often while moving… */
const SEND_EVERY_MS = 20_000;
/** …or sooner after moving this far… */
const SEND_AFTER_M = 50;
/** …and at least this often while standing still (the server treats 3 min without one as offline). */
const HEARTBEAT_MS = 60_000;

const metres = (a: LiveLocation, b: LiveLocation) => {
  const R = 6371000;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

const toLoc = (p: GeolocationPosition): LiveLocation => ({ lat: p.coords.latitude, lng: p.coords.longitude, accuracyM: Math.round(p.coords.accuracy) });

/** Browsers only give location to https pages (and localhost). */
export const insecureAddress = () => typeof window !== 'undefined' && !window.isSecureContext;

const geoError = (e: GeolocationPositionError) =>
  insecureAddress() || /secure origin/i.test(e.message)
    ? 'Your browser blocks location on this address because it is not https. See the steps below.'
    : e.code === e.PERMISSION_DENIED
      ? 'Location permission is off for this site. See the steps below to allow it.'
      : e.code === e.TIMEOUT
        ? 'Your location took too long. Go outside or near a window, check that GPS is on, and try again.'
        : 'Could not get your location. Turn on your phone’s location (GPS) and try again.';

export type LocationPermission = 'granted' | 'prompt' | 'denied' | 'insecure' | 'unsupported' | 'unknown';

/** What the browser will do when asked for location, kept up to date if the user changes it. */
export function useLocationPermission(): LocationPermission {
  const [state, setState] = useState<LocationPermission>('unknown');
  useEffect(() => {
    if (insecureAddress()) return setState('insecure');
    if (typeof navigator === 'undefined' || !navigator.geolocation) return setState('unsupported');
    let status: PermissionStatus | null = null;
    const update = () => status && setState(status.state as LocationPermission);
    navigator.permissions
      ?.query({ name: 'geolocation' })
      .then((s) => {
        status = s;
        update();
        s.addEventListener('change', update);
      })
      .catch(() => setState('unknown'));
    return () => status?.removeEventListener('change', update);
  }, []);
  return state;
}

function currentPosition(): Promise<LiveLocation> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return reject(new Error('This device cannot share its location.'));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve(toLoc(p)),
      (e) => reject(new Error(geoError(e))),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 10_000 },
    );
  });
}

/**
 * Online / offline for a delivery partner, with the phone's live location sent to the server
 * while online so the nearest offers reach them. Resumes sharing after a page reload.
 */
export function usePresence(profile: PartnerProfile | undefined, onProfile: (p: PartnerProfile) => void) {
  const [online, setOnline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSent, setLastSent] = useState<{ at: number; accuracyM?: number } | null>(null);
  const watchId = useRef<number | null>(null);
  const latest = useRef<LiveLocation | null>(null);
  const sent = useRef<{ at: number; loc: LiveLocation } | null>(null);
  const wakeLock = useRef<{ release: () => Promise<void> } | null>(null);

  const send = useCallback(
    async (loc: LiveLocation) => {
      sent.current = { at: Date.now(), loc };
      try {
        const { profile: p } = await deliveryService.location(loc);
        setLastSent({ at: Date.now(), accuracyM: loc.accuracyM });
        onProfile(p);
      } catch (err) {
        // The server says we are offline (e.g. approval removed): stop sharing.
        if (err instanceof ApiError && err.status === 409) {
          stopWatching();
          setOnline(false);
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [onProfile],
  );

  const stopWatching = () => {
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
    void wakeLock.current?.release().catch(() => undefined);
    wakeLock.current = null;
  };

  const startWatching = useCallback(() => {
    if (watchId.current !== null || typeof navigator === 'undefined' || !navigator.geolocation) return;
    watchId.current = navigator.geolocation.watchPosition(
      (p) => {
        const loc = toLoc(p);
        latest.current = loc;
        const last = sent.current;
        if (!last || Date.now() - last.at >= SEND_EVERY_MS || metres(last.loc, loc) >= SEND_AFTER_M) void send(loc);
      },
      (e) => setError(geoError(e)),
      { enableHighAccuracy: true, maximumAge: 10_000 },
    );
    // Keep the screen on while online, so the phone keeps the location coming (where supported).
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
    nav.wakeLock
      ?.request('screen')
      .then((l) => (wakeLock.current = l))
      .catch(() => undefined);
  }, [send]);

  // Resume after a reload when the server still has us online.
  useEffect(() => {
    if (!profile) return;
    setOnline(Boolean(profile.online));
    if (profile.online) startWatching();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.online]);

  // Heartbeat while standing still.
  useEffect(() => {
    if (!online) return;
    const t = setInterval(() => {
      const loc = latest.current ?? sent.current?.loc;
      if (loc && (!sent.current || Date.now() - sent.current.at >= HEARTBEAT_MS - 1000)) void send(loc);
    }, HEARTBEAT_MS);
    return () => clearInterval(t);
  }, [online, send]);

  useEffect(() => () => stopWatching(), []);

  const goOnline = async () => {
    setError(null);
    setBusy(true);
    try {
      const loc = await currentPosition();
      latest.current = loc;
      const { profile: p } = await deliveryService.presence(true, loc);
      sent.current = { at: Date.now(), loc };
      setLastSent({ at: Date.now(), accuracyM: loc.accuracyM });
      onProfile(p);
      setOnline(true);
      startWatching();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const goOffline = async () => {
    setError(null);
    setBusy(true);
    stopWatching();
    try {
      onProfile((await deliveryService.presence(false)).profile);
      setOnline(false);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return { online, busy, error, lastSent, goOnline, goOffline };
}
