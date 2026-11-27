import { Capacitor, CapacitorHttp, registerPlugin } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import type { BackgroundGeolocationPlugin, Location as BgLocation, CallbackError } from '@capacitor-community/background-geolocation';
import { supabase, supabaseUrl, supabaseAnonKey } from './supabase';
import { ensureLocationPermission, LOCATION_DENIED_MESSAGE } from './location';

// Live tracking of a provider on the way to a job (see supabase-live-tracking.sql).

export type ProviderLocation = {
  job_id: string;
  provider_id: string;
  latitude: number;
  longitude: number;
  heading: number | null;
  accuracy: number | null;
  updated_at: string;
};

export const TRACKING_CHANGED_EVENT = 'fixa:tracking-changed';

/** Tell the app-wide location sharer to re-check which job (if any) to share for. */
export function notifyTrackingChanged() {
  window.dispatchEvent(new Event(TRACKING_CHANGED_EVENT));
}

export async function markOnTheWay(jobId: string): Promise<{ error: string | null }> {
  const { error } = await supabase.from('jobs').update({ en_route_at: new Date().toISOString() }).eq('id', jobId);
  if (!error) notifyTrackingChanged();
  return { error: error?.message ?? null };
}

export async function markArrived(jobId: string): Promise<{ error: string | null }> {
  const { error } = await supabase.from('jobs').update({ arrived_at: new Date().toISOString() }).eq('id', jobId);
  if (!error) notifyTrackingChanged();
  return { error: error?.message ?? null };
}

export async function getProviderLocation(jobId: string): Promise<ProviderLocation | null> {
  const { data } = await supabase.from('provider_locations').select('*').eq('job_id', jobId).maybeSingle();
  return (data as ProviderLocation) ?? null;
}

export function subscribeToProviderLocation(jobId: string, onChange: (loc: ProviderLocation | null) => void): () => void {
  const channel = supabase
    .channel(`track-${jobId}`)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'provider_locations', filter: `job_id=eq.${jobId}` },
      (payload) => onChange(payload.eventType === 'DELETE' ? null : (payload.new as ProviderLocation))
    )
    .subscribe();
  return () => { supabase.removeChannel(channel); };
}

/** Rough driving ETA from straight-line distance (roads ~35% longer, ~35 km/h average in town). */
export function estimateEtaMinutes(km: number): number {
  return Math.max(1, Math.round(((km * 1.35) / 35) * 60));
}

/** Opens turn-by-turn directions to an address in the phone's maps app. */
export function openDirections(address: string) {
  const q = encodeURIComponent(address);
  const url = Capacitor.getPlatform() === 'ios'
    ? `https://maps.apple.com/?daddr=${q}&dirflg=d`
    : `https://www.google.com/maps/dir/?api=1&destination=${q}&travelmode=driving`;
  window.open(url, '_system');
}

// ── Provider-side sharing (one job at a time) ────────────────────────────────
//
// iOS / Android: @capacitor-community/background-geolocation keeps GPS running while
// the phone is locked or FIXA is in the background (Android shows a "sharing your
// location" notification, iOS shows the blue location pill). Positions are uploaded
// with native HTTP, because Android throttles WebView requests after ~5 min in the
// background.
// Web: the browser's own watchPosition (only works while the tab is open).

const BackgroundGeolocation = registerPlugin<BackgroundGeolocationPlugin>('BackgroundGeolocation');
const isNative = Capacitor.isNativePlatform();

const MIN_INTERVAL_MS = 5000;   // push at most every 5s…
const MIN_MOVE_M = 20;          // …unless moved at least 20m since the last push

let watchId: string | null = null;
let watchIsBackground = false;
let sharingJobId: string | null = null;
let lastPush: { t: number; lat: number; lng: number } | null = null;
let pushing = false;

function metersBetween(aLat: number, aLng: number, bLat: number, bLng: number) {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function currentlySharingJobId() {
  return sharingJobId;
}

const DENIED_ERROR = `${LOCATION_DENIED_MESSAGE} The customer can't follow you until you do.`;

type Fix = { latitude: number; longitude: number; heading: number | null; accuracy: number | null };

/** 'ok' | 'stop' (job no longer trackable / signed out) | 'retry' (network blip) */
async function pushLocation(jobId: string, providerId: string, fix: Fix): Promise<'ok' | 'stop' | 'retry'> {
  const row = {
    job_id: jobId,
    provider_id: providerId,
    latitude: fix.latitude,
    longitude: fix.longitude,
    heading: fix.heading,
    accuracy: fix.accuracy,
    updated_at: new Date().toISOString(),
  };

  if (!isNative) {
    const { error } = await supabase.from('provider_locations').upsert(row);
    if (!error) return 'ok';
    return error.code === '42501' ? 'stop' : 'retry'; // 42501 = blocked by RLS
  }

  try {
    const { data } = await supabase.auth.getSession(); // refreshes an expired token
    const token = data.session?.access_token;
    if (!token) return 'stop';
    const res = await CapacitorHttp.post({
      url: `${supabaseUrl}/rest/v1/provider_locations?on_conflict=job_id`,
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      data: row,
    });
    if (res.status >= 200 && res.status < 300) return 'ok';
    // RLS rejects once the job is closed / arrived → stop sharing.
    return res.status === 401 || res.status === 403 ? 'stop' : 'retry';
  } catch {
    return 'retry';
  }
}

export async function startSharingLocation(
  jobId: string,
  providerId: string,
  onError?: (message: string | null) => void,
): Promise<{ error: string | null }> {
  if (sharingJobId === jobId && watchId) return { error: null };
  await stopSharingLocation();

  const perm = await ensureLocationPermission();
  if (perm === 'denied') return { error: DENIED_ERROR };
  if (perm === 'unavailable') return { error: 'Turn on Location Services so the customer can follow you.' };

  sharingJobId = jobId;
  lastPush = null;

  const handleFix = async (fix: Fix) => {
    if (sharingJobId !== jobId) return;
    onError?.(null);
    const now = Date.now();
    if (lastPush) {
      const moved = metersBetween(lastPush.lat, lastPush.lng, fix.latitude, fix.longitude);
      if (now - lastPush.t < MIN_INTERVAL_MS && moved < MIN_MOVE_M) return;
    }
    if (pushing) return;
    pushing = true;
    const result = await pushLocation(jobId, providerId, fix);
    pushing = false;
    if (result === 'ok') lastPush = { t: now, lat: fix.latitude, lng: fix.longitude };
    if (result === 'stop' && sharingJobId === jobId) stopSharingLocation();
  };

  if (isNative) {
    watchIsBackground = true;
    watchId = await BackgroundGeolocation.addWatcher(
      {
        backgroundTitle: 'FIXA: sharing your live location',
        backgroundMessage: 'Your customer can follow you until you tap "I\'ve arrived".',
        requestPermissions: true,
        stale: false,
        distanceFilter: 10,
      },
      (loc?: BgLocation, err?: CallbackError) => {
        if (sharingJobId !== jobId) return;
        if (err) {
          if (err.code === 'NOT_AUTHORIZED') onError?.(DENIED_ERROR);
          else onError?.('Searching for GPS signal…');
          return;
        }
        if (loc) handleFix({ latitude: loc.latitude, longitude: loc.longitude, heading: loc.bearing ?? null, accuracy: loc.accuracy ?? null });
      },
    );
    return { error: null };
  }

  watchIsBackground = false;
  watchId = await Geolocation.watchPosition(
    { enableHighAccuracy: true, timeout: 20000, maximumAge: 3000 },
    (pos, err) => {
      if (sharingJobId !== jobId) return;
      if (err || !pos) {
        // code 1 = permission denied; 2/3 = no fix yet / timeout (keep watching)
        const code = (err as { code?: number } | undefined)?.code;
        if (code === 1) onError?.(DENIED_ERROR);
        else if (err) onError?.('Searching for GPS signal…');
        return;
      }
      const { latitude, longitude, heading, accuracy } = pos.coords;
      handleFix({ latitude, longitude, heading: heading ?? null, accuracy: accuracy ?? null });
    },
  );
  return { error: null };
}

/** Opens FIXA's page in the phone's Settings (to switch location access on). */
export async function openLocationSettings() {
  if (isNative) await BackgroundGeolocation.openSettings().catch(() => {});
}

export async function stopSharingLocation() {
  const id = watchId;
  const bg = watchIsBackground;
  watchId = null;
  sharingJobId = null;
  lastPush = null;
  if (id) {
    if (bg) await BackgroundGeolocation.removeWatcher({ id }).catch(() => {});
    else await Geolocation.clearWatch({ id }).catch(() => {});
  }
}
