import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { supabase } from './supabase';

export interface DeviceLocation {
  latitude: number;
  longitude: number;
  area: string; // human-readable suburb/city, reverse-geocoded
}

export class LocationError extends Error {}

// Reverse-geocode via OpenStreetMap Nominatim — no API key required.
async function reverseGeocode(latitude: number, longitude: number): Promise<string> {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&zoom=14&addressdetails=1`,
      { headers: { Accept: 'application/json' } },
    );
    if (!res.ok) throw new Error('reverse geocode failed');
    const data = await res.json();
    const a = data?.address || {};
    const parts = [a.suburb || a.neighbourhood || a.town || a.village || a.city_district, a.city || a.town || a.county]
      .filter(Boolean);
    return parts.length ? parts.join(', ') : (data?.display_name || `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`);
  } catch {
    return `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
  }
}

export type LocationPermission = 'granted' | 'prompt' | 'denied' | 'unavailable';

/**
 * Makes sure we're allowed to use GPS.
 * - iOS/Android: shows the native permission prompt if needed.
 * - Web: the plugin's requestPermissions() isn't implemented (it always throws), so we
 *   only check the browser's state — the browser prompts by itself on the first GPS read.
 */
export async function ensureLocationPermission(): Promise<LocationPermission> {
  if (Capacitor.isNativePlatform()) {
    try {
      const current = await Geolocation.checkPermissions();
      if (current.location === 'granted') return 'granted';
      const perm = await Geolocation.requestPermissions();
      return perm.location === 'granted' ? 'granted' : perm.location === 'denied' ? 'denied' : 'prompt';
    } catch {
      // Location services switched off on the device
      return 'unavailable';
    }
  }
  if (typeof navigator === 'undefined' || !navigator.geolocation) return 'unavailable';
  try {
    const st = await navigator.permissions?.query({ name: 'geolocation' as PermissionName });
    if (st?.state === 'denied') return 'denied';
    return st?.state === 'granted' ? 'granted' : 'prompt';
  } catch {
    return 'prompt'; // Permissions API missing (older Safari) — just try
  }
}

export const LOCATION_DENIED_MESSAGE = Capacitor.isNativePlatform()
  ? 'Location is off for FIXA. Turn it on in your phone Settings → FIXA → Location.'
  : 'Location is blocked for this site. Allow it from the padlock icon in your browser\'s address bar.';

// Requests permission (native prompt on iOS/Android, browser prompt on web) and
// returns the device's current GPS position plus a human-readable area name.
export async function getCurrentDeviceLocation(): Promise<DeviceLocation> {
  const perm = await ensureLocationPermission();
  if (perm === 'denied') throw new LocationError(LOCATION_DENIED_MESSAGE);
  if (perm === 'unavailable') throw new LocationError('Location services are turned off on this device.');

  const position = await Geolocation.getCurrentPosition({
    enableHighAccuracy: true,
    timeout: 15000,
  });

  const { latitude, longitude } = position.coords;
  const area = await reverseGeocode(latitude, longitude);

  return { latitude, longitude, area };
}

// Saves a fresh GPS fix to the current user's profile row.
export async function saveDeviceLocation(userId: string, loc: DeviceLocation) {
  const { error } = await supabase
    .from('profiles')
    .update({
      area: loc.area,
      latitude: loc.latitude,
      longitude: loc.longitude,
      location_updated_at: new Date().toISOString(),
    })
    .eq('id', userId);

  if (error) throw error;
}

// Grabs a fresh GPS fix and writes it to the user's profile so distances stay
// live. Returns null (instead of throwing) when permission/GPS is unavailable,
// so callers can fall back to the last saved coordinates.
export async function refreshMyLocation(userId: string | null): Promise<DeviceLocation | null> {
  try {
    const loc = await getCurrentDeviceLocation();
    if (userId && !userId.startsWith('demo-')) {
      await saveDeviceLocation(userId, loc).catch((err) => console.warn('Could not save location:', err));
    }
    return loc;
  } catch (err) {
    console.warn('Could not get device location:', err);
    return null;
  }
}

const EARTH_RADIUS_KM = 6371;

function toRad(deg: number) {
  return (deg * Math.PI) / 180;
}

// Great-circle distance between two coordinates, in kilometers.
export function distanceKm(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number {
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);

  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return EARTH_RADIUS_KM * 2 * Math.asin(Math.sqrt(h));
}

export function formatDistanceKm(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(1)} km`;
}
