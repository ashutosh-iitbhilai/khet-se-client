'use client';

import { useRef, useState } from 'react';
import { Camera, ImagePlus, Link2, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useFetch } from '@/hooks/useFetch';
import { uploadService, type UploadKind } from '@/services/upload.service';
import { OPTIMIZED_HOSTS } from '@/lib/imageHosts';

interface ImageListInputProps {
  value: string[];
  onChange: (urls: string[]) => void;
  kind: UploadKind;
  max: number;
  /** Tells the form an upload is running, so it can wait before saving. */
  onBusyChange?: (busy: boolean) => void;
}

const MAX_FILE_MB = 8;

/**
 * Photo picker. Uploads straight to Cloudinary when the server has it configured;
 * otherwise lets the farmer paste an https image link.
 */
export function ImageListInput({ value, onChange, kind, max, onBusyChange }: ImageListInputProps) {
  const { data: config } = useFetch(['config', 'uploads'], () => uploadService.config());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [url, setUrl] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  // Opens the phone camera directly (desktops fall back to choosing a file).
  const cameraRef = useRef<HTMLInputElement>(null);
  const full = value.length >= max;

  const addFiles = async (files: FileList | null) => {
    if (!files?.length) return;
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
      if (f.size > MAX_FILE_MB * 1024 * 1024) {
        problems.push(`${f.name} is larger than ${MAX_FILE_MB} MB.`);
        continue;
      }
      try {
        urls.push(await uploadService.upload(f, kind));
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
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => addFiles(e.target.files)} />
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
            <Button type="button" variant="outline" onClick={() => cameraRef.current?.click()} disabled={busy}>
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
