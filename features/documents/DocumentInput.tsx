'use client';

import { useRef, useState } from 'react';
import { FileCheck2, Link2, Loader2, Upload, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useFetch } from '@/hooks/useFetch';
import { documentService, type DocumentKind } from '@/services/onboarding.service';

const isDocId = (v: string) => /^[a-f0-9]{24}$/.test(v);

/**
 * One private document (ID proof, certificate). Uploads privately when the server has storage
 * configured; otherwise accepts an https link. The value is a document id or the link.
 */
export function DocumentInput({ id, value, onChange, kind, invalid }: { id: string; value: string; onChange: (v: string) => void; kind: DocumentKind; invalid?: boolean }) {
  const { data: config } = useFetch(['config', 'documents'], () => documentService.config());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [link, setLink] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const pick = async (file?: File) => {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      onChange(await documentService.upload(file, kind));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const open = async () => {
    if (!isDocId(value)) return window.open(value, '_blank', 'noopener');
    try {
      window.open((await documentService.url(value)).url, '_blank', 'noopener');
    } catch (err) {
      setError((err as Error).message);
    }
  };

  if (value) {
    return (
      <div className="flex items-center justify-between gap-3 border border-line bg-white px-3 py-2.5 text-sm">
        <button type="button" onClick={open} className="flex min-w-0 items-center gap-2 text-leaf hover:underline">
          <FileCheck2 className="h-4 w-4 shrink-0" aria-hidden />
          <span className="truncate">{isDocId(value) ? 'File uploaded privately: open' : value}</span>
        </button>
        <Button type="button" variant="ghost" size="sm" onClick={() => onChange('')} aria-label="Remove document">
          <X />
        </Button>
        {error && <p className="text-xs text-danger">{error}</p>}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {config?.enabled ? (
        <>
          <input ref={fileRef} id={id} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" capture="environment" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
          <Button type="button" variant="outline" onClick={() => fileRef.current?.click()} disabled={busy} aria-invalid={invalid}>
            {busy ? <Loader2 className="animate-spin" /> : <Upload />} {busy ? 'Uploading…' : 'Upload photo or PDF'}
          </Button>
          <p className="text-xs text-soil-muted">JPG, PNG, WebP or PDF, up to {Math.round((config.maxBytes ?? 0) / 1024 / 1024)} MB. Only Khet Se reviewers can open it.</p>
        </>
      ) : (
        <div className="flex gap-2">
          <Input id={id} value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://… link to the file" invalid={invalid} />
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              const v = link.trim();
              if (!/^https:\/\/\S+$/.test(v)) return setError('Give a link that starts with https://');
              setError(null);
              onChange(v);
              setLink('');
            }}
          >
            <Link2 /> Add
          </Button>
        </div>
      )}
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
    </div>
  );
}
