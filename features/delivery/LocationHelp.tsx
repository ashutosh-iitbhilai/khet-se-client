'use client';

import { useState } from 'react';
import { Copy, MapPin, RotateCw, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { LocationPermission } from './usePresence';

/**
 * Explains, for the browser's current state, how to let Khet Se use the phone's location:
 * the address is not https (browsers refuse outright), the permission was blocked, or the browser
 * has not asked yet.
 */
export function LocationHelp({ permission, onAllow, busy }: { permission: LocationPermission; onAllow: () => void; busy: boolean }) {
  const [copied, setCopied] = useState(false);
  const origin = typeof window !== 'undefined' ? window.location.origin : '';

  if (permission === 'insecure') {
    const copy = async () => {
      try {
        await navigator.clipboard.writeText(origin);
        setCopied(true);
      } catch {
        /* clipboard is also https-only on some browsers; the address is shown anyway */
      }
    };
    return (
      <Box icon={ShieldAlert} title="Location needs a secure (https) address">
        <p>
          This page is open at <strong className="font-mono">{origin}</strong>, which is not https. Browsers only share your location with https sites, so they block it here
          without asking.
        </p>
        <p className="font-semibold text-soil">Use the https link for Khet Se if you have one. To test on this address in Chrome (Android or computer):</p>
        <ol className="list-decimal space-y-1 pl-5">
          <li>
            Open a new tab and go to <strong className="font-mono">chrome://flags/#unsafely-treat-insecure-origin-as-secure</strong>
          </li>
          <li>
            Turn it to <strong>Enabled</strong> and type <strong className="font-mono">{origin}</strong> in the box
            <button type="button" onClick={copy} className="ml-2 inline-flex items-center gap-1 text-leaf hover:underline">
              <Copy className="h-3.5 w-3.5" aria-hidden /> {copied ? 'Copied' : 'Copy address'}
            </button>
          </li>
          <li>
            Tap <strong>Relaunch</strong>, come back here and press <strong>Go online</strong>, then <strong>Allow</strong>.
          </li>
        </ol>
      </Box>
    );
  }

  if (permission === 'denied') {
    return (
      <Box icon={ShieldAlert} title="Location is blocked for Khet Se">
        <p>You (or the browser) blocked location for this site earlier. To allow it:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Android Chrome:</strong> tap the icon left of the address (🔒 or ⓘ) → <strong>Permissions</strong> → <strong>Location</strong> → <strong>Allow</strong>.
          </li>
          <li>
            <strong>iPhone Safari:</strong> Settings → Safari → Location → <strong>Ask</strong> or <strong>Allow</strong>; also Settings → Privacy → Location Services → on.
          </li>
          <li>
            <strong>Computer:</strong> click the icon left of the address → Site settings → Location → <strong>Allow</strong>.
          </li>
        </ul>
        <p>Also check that your phone’s location (GPS) is switched on. Then reload this page.</p>
        <Button size="sm" variant="outline" onClick={() => window.location.reload()}>
          <RotateCw /> Reload page
        </Button>
      </Box>
    );
  }

  if (permission === 'prompt' || permission === 'unknown') {
    return (
      <Box icon={MapPin} title="Allow location to get offers" tone="info">
        <p>Khet Se uses your location only while you are online, to send you deliveries from farms near you. Your browser will ask: tap <strong>Allow</strong>.</p>
        <Button size="sm" loading={busy} onClick={onAllow}>
          <MapPin /> Allow location and go online
        </Button>
      </Box>
    );
  }

  if (permission === 'unsupported') {
    return (
      <Box icon={ShieldAlert} title="This browser can’t share location">
        <p>Open Khet Se in Chrome or Safari on your phone to go online.</p>
      </Box>
    );
  }
  return null;
}

function Box({ icon: Icon, title, tone = 'warn', children }: { icon: typeof MapPin; title: string; tone?: 'warn' | 'info'; children: React.ReactNode }) {
  return (
    <div className={`space-y-2 border-l-4 p-4 text-sm ${tone === 'warn' ? 'border-turmeric bg-amber-50' : 'border-leaf bg-sprout/60'}`}>
      <p className="flex items-center gap-2 font-semibold">
        <Icon className={`h-4 w-4 ${tone === 'warn' ? 'text-turmeric' : 'text-leaf'}`} aria-hidden /> {title}
      </p>
      <div className="space-y-2 text-soil-muted">{children}</div>
    </div>
  );
}
