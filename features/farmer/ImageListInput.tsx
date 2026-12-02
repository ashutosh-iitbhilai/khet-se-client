'use client';

import { useEffect, useRef, useState } from 'react';
import { Camera, CircleAlert, ImagePlus, Link2, Loader2, MapPin, MapPinOff, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useFetch } from '@/hooks/useFetch';
import { uploadService, type DeviceFix, type PhotoCheck, type UploadKind } from '@/services/upload.service';
import { OPTIMIZED_HOSTS } from '@/lib/imageHosts';
import { compressImage } from '@/lib/compressImage';

interface ImageListInputProps {
  value: string[];
  onChange: (urls: string[]) => void;
  kind: UploadKind;
  max: number;
  /** Tells the form an upload is running, so it can wait before saving. */
  onBusyChange?: (busy: boolean) => void;
  /**
   * Geotag check: after each upload the server says where the photo was taken and, with a farm,
   * whether that is at the farm. "Take photo" also records the phone's location.
   */
  geo?: {
    farmId?: string | null;
    /** Checks already stored for the current photos (editing). */
    initial?: PhotoCheck[];
    onCheck?: (check: PhotoCheck) => void;
    onDeviceFix?: (fix: DeviceFix) => void;
  };
}

/** The phone's location now (null if refused or unavailable within 10 s). */
function currentFix(): Promise<{ lat: number; lng: number; accuracyM: number } | null> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) return Promise.resolve(null);
  return new Promise((resolve) =>
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracyM: Math.round(p.coords.accuracy) }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 },
    ),
  );
}

const km = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`);

/** Small label on a photo: where it was taken. */
function GeoBadge({ check }: { check?: PhotoCheck }) {
  if (!check) return null;
  const base = 'absolute inset-x-0 bottom-0 flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold leading-tight text-white';
  if (check.status === 'at_farm')
    return (
      <span className={`${base} bg-leaf/90`} title={check.source === 'device' ? 'By your phone location' : 'From the photo’s GPS'}>
        <MapPin className="h-3 w-3 shrink-0" aria-hidden /> At farm · {km(check.distanceM ?? 0)}
      </span>
    );
  if (check.status === 'away')
    return (
      <span className={`${base} bg-danger/90`}>
        <CircleAlert className="h-3 w-3 shrink-0" aria-hidden /> {km(check.distanceM ?? 0)} from farm
      </span>
    );
  if (check.lat !== undefined)
    return (
      <span className={`${base} bg-soil/80`}>
        <MapPin className="h-3 w-3 shrink-0" aria-hidden /> Location found
      </span>
    );
  return (
    <span className={`${base} bg-soil/70`}>
      <MapPinOff className="h-3 w-3 shrink-0" aria-hidden /> No location
    </span>
  );
}

const MAX_FILE_MB = 8;

/**
 * Photo picker. Uploads straight to Cloudinary when the server has it configured;
 * otherwise lets the farmer paste an https image link.
 */
export function ImageListInput({ value, onChange, kind, max, onBusyChange, geo }: ImageListInputProps) {
  const { data: config } = useFetch(['config', 'uploads'], () => uploadService.config());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [url, setUrl] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  // Opens the phone camera directly (desktops fall back to choosing a file).
  const cameraRef = useRef<HTMLInputElement>(null);
  const full = value.length >= max;
  const [checks, setChecks] = useState<Record<string, PhotoCheck>>(() => Object.fromEntries((geo?.initial ?? []).map((c) => [c.url, c])));
  // Location being fetched for the photo the farmer is taking with the camera.
  const pendingFix = useRef<Promise<{ lat: number; lng: number; accuracyM: number } | null> | null>(null);

  const runCheck = async (u: string, fix?: { lat: number; lng: number; accuracyM: number } | null) => {
    if (!geo) return;
    try {
      const c = await uploadService.photoCheck({ url: u, farm: geo.farmId ?? undefined, ...(fix ?? {}) });
      setChecks((prev) => ({ ...prev, [u]: c }));
      geo.onCheck?.(c);
    } catch {
      /* the check is advisory here; the server checks again on save */
    }
  };
  // A different farm chosen: check the photos again against it.
  useEffect(() => {
    if (!geo?.farmId) return;
    for (const u of value) if (checks[u] && checks[u]!.status !== 'no_location') void runCheck(u, checks[u]!.source === 'device' ? { lat: checks[u]!.lat!, lng: checks[u]!.lng!, accuracyM: 0 } : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo?.farmId]);

  const addFiles = async (files: FileList | null, fromCamera = false) => {
    if (!files?.length) return;
    const fix = fromCamera ? await (pendingFix.current ?? Promise.resolve(null)) : null;
    pendingFix.current = null;
    setError(null);
    setBusy(true);
    onBusyChange?.(true);
    const room = max - value.length;
    const all = Array.from(files);
    const picked = all.slice(0, room);
    const problems: string[] = [];
    if (all.length > room) problems.push(`Only ${max} photos are allowed, so ${all.length - room} ${all.length - room === 1 ? 'was' : 'were'} not added.`);
    const urls: string[] = [];
    // Each photo is kept as soon as it uploads: one failure doesn't lose the others.
    for (const f of picked) {
      // Camera photos are often 8–20 MB: made smaller first (GPS tag kept), one at a time to spare memory.
      const small = await compressImage(f);
      if (small.size > MAX_FILE_MB * 1024 * 1024) {
        problems.push(`${f.name} is larger than ${MAX_FILE_MB} MB even after making it smaller.`);
        continue;
      }
      try {
        const u = await uploadService.upload(small, kind);
        urls.push(u);
        if (fix) geo?.onDeviceFix?.({ url: u, ...fix });
        void runCheck(u, fix);
      } catch (err) {
        problems.push(`${f.name}: ${(err as Error).message}`);
      }
    }
    if (urls.length) onChange([...value, ...urls]);
    if (problems.length) setError(problems.join(' '));
    setBusy(false);
    onBusyChange?.(false);
    if (fileRef.current) fileRef.current.value = '';
    if (cameraRef.current) cameraRef.current.value = '';
  };

  const addUrl = () => {
    const v = url.trim();
    if (!/^https:\/\/\S+$/.test(v)) return setError('Paste a link that starts with https://');
    // Same allow-list as the API (ALLOWED_IMAGE_HOSTS): other sites' images are refused.
    let host = '';
    try {
      host = new URL(v).hostname.toLowerCase();
    } catch {
      /* handled below */
    }
    if (!(OPTIMIZED_HOSTS as readonly string[]).includes(host)) {
      return setError(`Use a photo link from ${OPTIMIZED_HOSTS.join(', ')}.`);
    }
    if (value.includes(v)) return setError('This photo is already added');
    setError(null);
    onChange([...value, v]);
    setUrl('');
  };

  const pickers = config?.enabled && (
    <>
      <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(e) => addFiles(e.target.files)} />
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => addFiles(e.target.files, true)} />
    </>
  );

  return (
    <div className="space-y-3">
      {pickers}
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
        {value.map((src, i) => (
          <li key={src} className="group relative aspect-square overflow-hidden border border-line bg-sand">
            {/* Farmer-supplied URLs can be any host, so a plain <img> is used here. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt={`Photo ${i + 1}`} className="h-full w-full object-cover" loading="lazy" />
            {geo && <GeoBadge check={checks[src]} />}
            {i === 0 && <span className="absolute left-0 top-0 bg-leaf px-1.5 py-0.5 text-[10px] font-semibold uppercase text-white">Cover</span>}
            <button
              type="button"
              onClick={() => onChange(value.filter((v) => v !== src))}
              className="absolute right-1 top-1 bg-white/90 p-1 text-soil hover:text-danger"
              aria-label={`Remove photo ${i + 1}`}
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </li>
        ))}
        {/* A big tile to click: the main way to add a photo. */}
        {!full && config?.enabled && (
          <li>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={busy}
              className="flex aspect-square w-full flex-col items-center justify-center gap-1 border-2 border-dashed border-leaf/50 bg-sprout/40 p-2 text-center text-xs font-medium text-leaf-dark hover:border-leaf hover:bg-sprout"
            >
              {busy ? <Loader2 className="h-6 w-6 animate-spin" aria-hidden /> : <ImagePlus className="h-6 w-6" aria-hidden />}
              {busy ? 'Uploading…' : value.length ? 'Add another photo' : 'Click to add a photo'}
            </button>
          </li>
        )}
      </ul>

      {!full &&
        (config?.enabled ? (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                // Ask for the phone's location now, while the camera opens.
                if (geo) pendingFix.current = currentFix();
                cameraRef.current?.click();
              }}
              disabled={busy}
            >
              <Camera /> Take photo
            </Button>
            <Button type="button" variant="ghost" onClick={() => fileRef.current?.click()} disabled={busy}>
              <ImagePlus /> Choose from gallery
            </Button>
          </div>
        ) : (
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-soil-muted" />
              <Input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addUrl();
                  }
                }}
                placeholder="Paste photo link (https://…)"
                className="pl-9"
                aria-label="Photo link"
              />
            </div>
            <Button type="button" variant="outline" onClick={addUrl}>
              Add
            </Button>
          </div>
        ))}

      {geo && Object.values(checks).some((c) => value.includes(c.url) && c.status === 'away') && (
        <p role="alert" className="text-xs text-danger">
          A photo was taken away from your farm. Remove it and take the photo at the farm.
        </p>
      )}
      <p className="text-xs text-soil-muted">
        {value.length}/{max} photos. The first photo is the cover.
        {config && !config.enabled && ' Direct photo upload is not set up on this server yet.'}
      </p>
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
