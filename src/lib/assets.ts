import { supabase } from './supabase';
import { getConsumerJobs, type DbJob } from './jobs';
import { compressImage } from './jobPhotos';
import type { Claim, Policy } from './insurance';

// Insured "assets": the customer's property and vehicles, with their service history.
// Service history = completed FIXA jobs (automatic) + records the customer adds.

export type AssetKind = 'property' | 'vehicle';
export type VehicleType = 'car' | 'bakkie' | 'motorcycle' | 'caravan';

export const VEHICLE_TYPES: { id: VehicleType; label: string; emoji: string }[] = [
  { id: 'car', label: 'Car', emoji: '🚗' },
  { id: 'bakkie', label: 'Bakkie', emoji: '🛻' },
  { id: 'motorcycle', label: 'Motorcycle', emoji: '🏍️' },
  { id: 'caravan', label: 'Caravan', emoji: '🚐' },
];
export const vehicleTypeInfo = (t: VehicleType | null | undefined) => VEHICLE_TYPES.find((v) => v.id === t) ?? VEHICLE_TYPES[0];

/** Minimum number of vehicle photos needed before cover can be activated. */
export const MIN_VEHICLE_PHOTOS = 4;
export const MAX_VEHICLE_PHOTOS = 8;

/** Loose VIN check: 11–17 letters/digits (pre-1981 and some trailers/caravans are shorter than 17). */
export const normaliseVin = (v: string) => v.replace(/[\s-]/g, '').toUpperCase();
export const isValidVin = (v: string) => /^[A-HJ-NPR-Z0-9]{11,17}$/.test(normaliseVin(v));

export type InsuredAsset = {
  id: string;
  consumer_id: string;
  kind: AssetKind;
  name: string;              // "Home" / "Toyota Fortuner"
  address: string | null;    // property address, or where the vehicle is kept
  year: number | null;
  registration: string | null;
  odometer_km: number | null;
  vehicle_type?: VehicleType | null;
  vin?: string | null;
  photos?: string[];
  created_at: string;
};

export type ServiceLog = {
  id: string;
  asset_id: string;
  consumer_id: string;
  title: string;
  provider_name: string | null;
  amount: number | null;
  service_date: string;
  odometer_km: number | null;
  created_at: string;
};

export type MaintenanceItem = {
  id: string;
  title: string;
  provider: string;
  amount: number | null;
  date: string;
  odometer_km: number | null;
  source: 'fixa' | 'log';
};

const VEHICLE_TRADES = /mechanic|auto|panel|tyre|car/i;

/** Completed FIXA jobs count as maintenance: mechanic jobs for vehicles, the rest for property. */
export function jobsForAsset(asset: InsuredAsset, jobs: DbJob[]): MaintenanceItem[] {
  return jobs
    .filter((j) => j.status === 'completed')
    .filter((j) => (asset.kind === 'vehicle' ? VEHICLE_TRADES.test(j.provider_trade) : !VEHICLE_TRADES.test(j.provider_trade)))
    .map((j) => ({
      id: `job-${j.id}`, title: j.title, provider: j.provider_name, amount: Number(j.price) || null,
      date: j.updated_at || j.created_at, odometer_km: null, source: 'fixa' as const,
    }));
}

export function maintenanceFor(asset: InsuredAsset, jobs: DbJob[], logs: ServiceLog[]): MaintenanceItem[] {
  const fromLogs: MaintenanceItem[] = logs
    .filter((l) => l.asset_id === asset.id)
    .map((l) => ({
      id: l.id, title: l.title, provider: l.provider_name || '—', amount: l.amount,
      date: l.service_date, odometer_km: l.odometer_km, source: 'log' as const,
    }));
  return [...jobsForAsset(asset, jobs), ...fromLogs].sort((a, b) => b.date.localeCompare(a.date));
}

// ── FIXA Risk Score ──────────────────────────────────────────────────────────
// A simple, explainable score (0–100). Regular servicing through FIXA lifts it;
// recent claims lower it. Better scores earn a premium discount.

export type RiskScore = {
  score: number;
  label: 'Excellent' | 'Good' | 'Fair' | 'High risk';
  color: string;
  discountPct: number;
  factors: { text: string; positive: boolean }[];
};

const DAY = 86400000;

export function riskScore(asset: InsuredAsset, maintenance: MaintenanceItem[], claims: Claim[], policies: Policy[]): RiskScore {
  const now = Date.now();
  const within = (iso: string, days: number) => now - new Date(iso).getTime() <= days * DAY;
  const factors: RiskScore['factors'] = [];
  let score = 55;

  const recent = maintenance.filter((m) => within(m.date, 365));
  const fixaRecent = recent.filter((m) => m.source === 'fixa').length;
  if (recent.length) {
    const pts = Math.min(24, recent.length * 6 + fixaRecent * 2);
    score += pts;
    factors.push({ text: `${recent.length} service${recent.length > 1 ? 's' : ''} in the last 12 months`, positive: true });
  } else {
    factors.push({ text: 'No servicing recorded in the last 12 months', positive: false });
  }

  const lastService = maintenance[0];
  if (lastService && within(lastService.date, 180)) {
    score += 8;
    factors.push({ text: 'Serviced in the last 6 months', positive: true });
  }

  const assetPolicyIds = new Set(policies.filter((p) => p.asset_id === asset.id).map((p) => p.id));
  const recentClaims = claims.filter((c) => assetPolicyIds.has(c.policy_id) && within(c.created_at, 365) && c.status !== 'rejected');
  if (recentClaims.length) {
    score -= Math.min(30, recentClaims.length * 10);
    factors.push({ text: `${recentClaims.length} claim${recentClaims.length > 1 ? 's' : ''} in the last 12 months`, positive: false });
  } else {
    score += 8;
    factors.push({ text: 'No claims in the last 12 months', positive: true });
  }

  if (asset.kind === 'vehicle' && asset.year && new Date().getFullYear() - asset.year > 12) {
    score -= 6;
    factors.push({ text: 'Vehicle older than 12 years', positive: false });
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const label = score >= 80 ? 'Excellent' : score >= 65 ? 'Good' : score >= 45 ? 'Fair' : 'High risk';
  const color = score >= 80 ? '#27AE60' : score >= 65 ? '#27AE60' : score >= 45 ? '#D9A200' : '#E53E3E';
  const discountPct = score >= 80 ? 15 : score >= 65 ? 8 : 0;
  return { score, label, color, discountPct, factors };
}

/** Next-service reminders for vehicles, from the service history. */
export function vehicleReminders(asset: InsuredAsset, maintenance: MaintenanceItem[]) {
  const out: { label: string; value: string; pct: number }[] = [];
  const lastService = maintenance.find((m) => /service|oil/i.test(m.title)) ?? maintenance[0];
  if (lastService) {
    const due = new Date(lastService.date).getTime() + 182 * DAY;
    const days = Math.round((due - Date.now()) / DAY);
    out.push({ label: 'Next service', value: days >= 0 ? `${days} days` : `${-days} days overdue`, pct: Math.max(0, Math.min(100, (days / 182) * 100)) });
  }
  const brakes = maintenance.find((m) => /brake/i.test(m.title));
  if (brakes && brakes.odometer_km != null && asset.odometer_km != null) {
    const used = asset.odometer_km - brakes.odometer_km;
    const pct = Math.max(0, Math.min(100, 100 - (used / 40000) * 100));
    out.push({ label: 'Brake pads', value: `${Math.round(pct)}%`, pct });
  }
  return out;
}

export function assetTitle(a: InsuredAsset) {
  return a.kind === 'vehicle' ? `${a.name}${a.year ? ` ${a.year}` : ''}` : a.name;
}

// ── Vehicle photos (private bucket, "<consumer_id>/<uuid>.jpg") ─────────────────
const PHOTO_BUCKET = 'asset-photos';

export async function uploadAssetPhoto(consumerId: string, file: File): Promise<string> {
  const blob = await compressImage(file);
  const path = `${consumerId}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(path, blob, { contentType: 'image/jpeg' });
  if (error) throw new Error(error.message);
  return path;
}

export async function deleteAssetPhotos(paths: string[]) {
  if (paths.length) await supabase.storage.from(PHOTO_BUCKET).remove(paths);
}

export async function getAssetPhotoUrls(paths: string[]): Promise<string[]> {
  if (!paths.length) return [];
  const { data } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(paths, 60 * 60);
  return (data || []).map((d) => d.signedUrl).filter(Boolean) as string[];
}

// ── Data access ───────────────────────────────────────────────────────────────
export async function getAssets(consumerId: string): Promise<InsuredAsset[]> {
  const { data } = await supabase.from('insured_assets').select('*').eq('consumer_id', consumerId).order('created_at');
  return (data as InsuredAsset[]) ?? [];
}

export async function createAsset(input: Omit<InsuredAsset, 'id' | 'created_at'>): Promise<{ asset: InsuredAsset | null; error: string | null }> {
  const { data, error } = await supabase.from('insured_assets').insert(input).select().single();
  return { asset: (data as InsuredAsset) ?? null, error: error?.message ?? null };
}

export async function updateAsset(id: string, patch: Partial<InsuredAsset>): Promise<{ error: string | null }> {
  const { error } = await supabase.from('insured_assets').update(patch).eq('id', id);
  return { error: error?.message ?? null };
}

export async function getServiceLogs(consumerId: string): Promise<ServiceLog[]> {
  const { data } = await supabase.from('asset_service_logs').select('*').eq('consumer_id', consumerId).order('service_date', { ascending: false });
  return (data as ServiceLog[]) ?? [];
}

export async function addServiceLog(input: Omit<ServiceLog, 'id' | 'created_at'>): Promise<{ log: ServiceLog | null; error: string | null }> {
  const { data, error } = await supabase.from('asset_service_logs').insert(input).select().single();
  return { log: (data as ServiceLog) ?? null, error: error?.message ?? null };
}

export async function getCompletedJobs(consumerId: string): Promise<DbJob[]> {
  return (await getConsumerJobs(consumerId)).filter((j) => j.status === 'completed');
}

// ── Demo data ─────────────────────────────────────────────────────────────────
const ago = (d: number) => new Date(Date.now() - d * DAY).toISOString();

export const DEMO_ASSETS: InsuredAsset[] = [
  { id: 'demo-asset-home', consumer_id: 'demo', kind: 'property', name: 'Home', address: '45 Bellview Way, Randburg', year: null, registration: null, odometer_km: null, created_at: ago(400) },
  { id: 'demo-asset-car', consumer_id: 'demo', kind: 'vehicle', name: 'Toyota Fortuner', address: '45 Bellview Way, Randburg', year: 2020, registration: 'ABC123EC', odometer_km: 56300, vehicle_type: 'car', vin: 'AHTKB3FS402512345', photos: [], created_at: ago(400) },
];

export const DEMO_LOGS: ServiceLog[] = [
  { id: 'demo-log-1', asset_id: 'demo-asset-car', consumer_id: 'demo', title: 'Major service', provider_name: "Mike's Auto Hub", amount: 2750, service_date: ago(95).slice(0, 10), odometer_km: 56300, created_at: ago(95) },
  { id: 'demo-log-2', asset_id: 'demo-asset-car', consumer_id: 'demo', title: 'Brake pads replaced', provider_name: "Mike's Auto Hub", amount: 1850, service_date: ago(200).slice(0, 10), odometer_km: 49800, created_at: ago(200) },
  { id: 'demo-log-3', asset_id: 'demo-asset-home', consumer_id: 'demo', title: 'Geyser service', provider_name: 'Sipho the Plumber', amount: 1200, service_date: ago(60).slice(0, 10), odometer_km: null, created_at: ago(60) },
  { id: 'demo-log-4', asset_id: 'demo-asset-home', consumer_id: 'demo', title: 'DB board inspection', provider_name: 'Maya Electrical', amount: 1200, service_date: ago(130).slice(0, 10), odometer_km: null, created_at: ago(130) },
];
