import { supabase } from './supabase';
import { compressImage } from './jobPhotos';
import type { Screen } from '../types';
import type { SceneKind } from '../components/Scenes';

/** Underwriter shown on insurance screens. */
export const INSURER_NAME = 'PUBLICON Insurance';
/** 24h assistance line. Set this to the insurer's real number before launch (null hides the call button). */
export const ASSISTANCE_LINE: string | null = null;

// ── Products ──────────────────────────────────────────────────────────────────
export type ProductId = 'home_contents' | 'buildings' | 'vehicle' | 'gadget' | 'geyser';

export type InsuranceProduct = {
  id: ProductId;
  name: string;
  tagline: string;
  emoji: string;
  itemLabel: string;          // what the customer describes when taking cover
  itemPlaceholder: string;
  minSum: number;
  maxSum: number;
  defaultSum: number;
  annualRate: number;         // % of sum insured per year (indicative only)
  minMonthly: number;
  covers: string[];
  incidents: string[];
  scene: SceneKind;
  assetKind: 'property' | 'vehicle' | null;
  /** FIXA trade that repairs most claims on this product (used to suggest contractors). */
  trade: string;
  /** Excess amounts the customer can pick from (Rand per claim). A higher excess lowers the premium. */
  excessOptions: number[];
};

export const PRODUCTS: InsuranceProduct[] = [
  {
    id: 'home_contents', name: 'Home Contents', emoji: '🛋️',
    tagline: 'Furniture, appliances & belongings',
    itemLabel: 'Address / description', itemPlaceholder: 'e.g. 45 Bellview Way, Randburg',
    minSum: 50_000, maxSum: 2_000_000, defaultSum: 250_000, annualRate: 1.1, minMonthly: 89,
    covers: ['Theft & break-ins', 'Fire, storm & flood', 'Accidental damage', 'Power surge'],
    incidents: ['Theft / break-in', 'Fire', 'Storm or flood', 'Power surge', 'Accidental damage', 'Other'],
    scene: 'home', assetKind: 'property', trade: 'Plumber',
    excessOptions: [1_000, 2_500, 5_000, 7_500, 10_000],
  },
  {
    id: 'buildings', name: 'Buildings', emoji: '🏠',
    tagline: 'The structure of your home',
    itemLabel: 'Property address', itemPlaceholder: 'e.g. 12 Oak St, Sandton',
    minSum: 300_000, maxSum: 10_000_000, defaultSum: 1_500_000, annualRate: 0.32, minMonthly: 149,
    covers: ['Roof, walls & foundations', 'Burst pipes & geysers', 'Subsidence', 'Lightning & storm'],
    incidents: ['Burst pipe / leak', 'Roof damage', 'Storm damage', 'Fire', 'Electrical fault', 'Other'],
    scene: 'buildings', assetKind: 'property', trade: 'Renovation',
    excessOptions: [2_500, 5_000, 10_000, 15_000, 25_000],
  },
  {
    id: 'vehicle', name: 'Vehicle', emoji: '🚗',
    tagline: 'Comprehensive car cover',
    itemLabel: 'Make, model & year', itemPlaceholder: 'e.g. Toyota Corolla 2019',
    minSum: 30_000, maxSum: 1_500_000, defaultSum: 220_000, annualRate: 4.2, minMonthly: 399,
    covers: ['Accidents & collisions', 'Theft & hijacking', 'Windscreen & glass', 'Hail & storm damage'],
    incidents: ['Accident / collision', 'Theft or hijacking', 'Windscreen / glass', 'Hail damage', 'Mechanical breakdown', 'Other'],
    scene: 'vehicle', assetKind: 'vehicle', trade: 'Mechanic',
    excessOptions: [2_500, 5_000, 7_500, 10_000, 15_000],
  },
  {
    id: 'gadget', name: 'Gadgets', emoji: '📱',
    tagline: 'Phones, laptops & tablets',
    itemLabel: 'Device', itemPlaceholder: 'e.g. iPhone 15 Pro, 256GB',
    minSum: 2_000, maxSum: 80_000, defaultSum: 18_000, annualRate: 8.5, minMonthly: 49,
    covers: ['Cracked screens', 'Liquid damage', 'Theft', 'Loss (optional)'],
    incidents: ['Cracked screen', 'Liquid damage', 'Theft', 'Stopped working', 'Other'],
    scene: 'gadget', assetKind: null, trade: 'Other',
    excessOptions: [250, 500, 1_000, 1_500, 2_500],
  },
  {
    id: 'geyser', name: 'Geyser & Plumbing', emoji: '🚿',
    tagline: 'Burst geysers & water damage',
    itemLabel: 'Property address', itemPlaceholder: 'e.g. 12 Oak St, Sandton',
    minSum: 10_000, maxSum: 60_000, defaultSum: 25_000, annualRate: 3.0, minMonthly: 39,
    covers: ['Geyser replacement', 'Resulting water damage', 'Pipe repairs', 'Free FIXA plumber call-out'],
    incidents: ['Burst geyser', 'Leaking pipe', 'Element / thermostat', 'Water damage', 'Other'],
    scene: 'geyser', assetKind: 'property', trade: 'Plumber',
    excessOptions: [500, 750, 1_000, 1_500, 2_500],
  },
];

export const getProduct = (id: string) => PRODUCTS.find((p) => p.id === id) ?? PRODUCTS[0];

/** Premium multiplier per excess step: lowest excess costs most, highest costs least. */
const EXCESS_FACTORS = [1.2, 1.1, 1.0, 0.92, 0.85];
export const DEFAULT_EXCESS_IDX = 2;

/** Optional roadside assistance add-on for vehicles (towing, jump-starts, flat tyres, lock-outs, fuel). */
export const ROADSIDE_MONTHLY = 89;
export const ROADSIDE_COVERS = ['24/7 towing to the nearest approved repairer', 'Jump-starts & flat tyres', 'Lock-out & lost keys help', 'Emergency fuel delivery'];

/**
 * Indicative monthly premium. Real pricing must come from the underwriting partner.
 * The chosen excess only changes the premium; roadside assistance is a flat add-on.
 */
export function quotePremium(product: InsuranceProduct, sumInsured: number, excessIdx = DEFAULT_EXCESS_IDX, discountPct = 0, roadside = false) {
  const idx = Math.max(0, Math.min(product.excessOptions.length - 1, excessIdx));
  const factor = EXCESS_FACTORS[idx] ?? 1;
  const base = Math.round(Math.max(product.minMonthly, (sumInsured * product.annualRate) / 100 / 12) * factor);
  const addOn = roadside && product.assetKind === 'vehicle' ? ROADSIDE_MONTHLY : 0;
  const discounted = Math.round(base * (1 - discountPct / 100));
  return { monthly: discounted + addOn, full: base + addOn, excess: product.excessOptions[idx], roadside: addOn };
}

/** Which FIXA trade can repair damage from a given claim. */
export function repairScreenFor(product: ProductId, incident: string): Screen | null {
  const i = incident.toLowerCase();
  if (product === 'gadget') return null;
  if (product === 'vehicle') return i.includes('theft') ? null : 'mechanic-screen';
  if (i.includes('geyser') || i.includes('pipe') || i.includes('leak') || i.includes('water') || i.includes('flood')) return 'plumber-screen';
  if (i.includes('electr') || i.includes('surge') || i.includes('element') || i.includes('thermostat')) return 'electrician-screen';
  if (i.includes('theft') || i.includes('break-in')) return 'security-screen';
  if (i.includes('roof') || i.includes('storm') || i.includes('fire') || i.includes('damage')) return 'renovation-screen';
  return 'other-screen';
}

// ── Records ───────────────────────────────────────────────────────────────────
export type PolicyStatus = 'active' | 'cancelled' | 'lapsed';
export type ClaimStatus = 'submitted' | 'in_review' | 'approved' | 'rejected' | 'paid';

export type Policy = {
  id: string;
  consumer_id: string;
  policy_number: string;
  product: ProductId;
  item_description: string;
  sum_insured: number;
  excess: number;
  monthly_premium: number;
  status: PolicyStatus;
  start_date: string;
  created_at: string;
  asset_id?: string | null;
  roadside_assistance?: boolean;
};

export type Claim = {
  id: string;
  consumer_id: string;
  policy_id: string;
  claim_number: string;
  incident_type: string;
  incident_date: string;
  description: string;
  /** Legacy: customer's own estimate. New claims leave this empty; the assessor sets assessed_amount. */
  amount_claimed: number | null;
  /** Damage estimate from the assessor, once the claim has been assessed. */
  assessed_amount?: number | null;
  amount_approved: number | null;
  photos: string[];
  status: ClaimStatus;
  status_note: string | null;
  created_at: string;
  updated_at: string;
  contractor_id?: string | null;
  contractor_name?: string | null;
};

export const CLAIM_STEPS: { status: ClaimStatus; label: string }[] = [
  { status: 'submitted', label: 'Submitted' },
  { status: 'in_review', label: 'Assessing' },
  { status: 'approved',  label: 'Approved' },
  { status: 'paid',      label: 'Paid out' },
];

export const CLAIM_STATUS_LABEL: Record<ClaimStatus, string> = {
  submitted: 'Submitted', in_review: 'Being assessed', approved: 'Approved', rejected: 'Declined', paid: 'Paid out',
};

const ref = (prefix: string) =>
  `${prefix}-${new Date().getFullYear().toString().slice(2)}${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

/** What a claim is worth so far: payout if approved, else the assessor's estimate. Null while awaiting assessment. */
export const claimAmount = (c: Claim) => c.amount_approved ?? c.assessed_amount ?? c.amount_claimed ?? null;

export const formatRand = (n: number) => `R${Math.round(n).toLocaleString('en-ZA').replace(/,/g, ' ')}`;

// ── Data access ───────────────────────────────────────────────────────────────
export async function getPolicies(consumerId: string): Promise<Policy[]> {
  const { data } = await supabase
    .from('insurance_policies').select('*')
    .eq('consumer_id', consumerId).order('created_at', { ascending: false });
  return (data as Policy[]) ?? [];
}

export async function getClaims(consumerId: string): Promise<Claim[]> {
  const { data } = await supabase
    .from('insurance_claims').select('*')
    .eq('consumer_id', consumerId).order('created_at', { ascending: false });
  return (data as Claim[]) ?? [];
}

export async function createPolicy(input: {
  consumer_id: string;
  product: ProductId;
  item_description: string;
  sum_insured: number;
  excess: number;
  monthly_premium: number;
  asset_id?: string | null;
  roadside_assistance?: boolean;
}): Promise<{ policy: Policy | null; error: string | null }> {
  const { data, error } = await supabase
    .from('insurance_policies')
    .insert({ ...input, policy_number: ref('FXP') })
    .select().single();
  return { policy: (data as Policy) ?? null, error: error?.message ?? null };
}

export async function cancelPolicy(id: string): Promise<{ error: string | null }> {
  const { error } = await supabase.from('insurance_policies').update({ status: 'cancelled' }).eq('id', id);
  return { error: error?.message ?? null };
}

export async function submitClaim(input: {
  consumer_id: string;
  policy_id: string;
  incident_type: string;
  incident_date: string;
  description: string;
  photos: string[];
  contractor_id?: string | null;
  contractor_name?: string | null;
}): Promise<{ claim: Claim | null; error: string | null }> {
  const { data, error } = await supabase
    .from('insurance_claims')
    .insert({ ...input, claim_number: ref('FXC') })
    .select().single();
  return { claim: (data as Claim) ?? null, error: error?.message ?? null };
}

const BUCKET = 'claim-photos';

export async function uploadClaimPhoto(consumerId: string, file: File): Promise<string> {
  const blob = await compressImage(file);
  const path = `${consumerId}/${crypto.randomUUID()}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg' });
  if (error) throw new Error(error.message);
  return path;
}

export async function deleteClaimPhotos(paths: string[]) {
  if (paths.length) await supabase.storage.from(BUCKET).remove(paths);
}

export async function getClaimPhotoUrls(paths: string[]): Promise<string[]> {
  if (!paths.length) return [];
  const { data } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 60 * 60);
  return (data || []).map((d) => d.signedUrl).filter(Boolean) as string[];
}

// ── Demo data ─────────────────────────────────────────────────────────────────
const daysAgo = (d: number) => new Date(Date.now() - d * 86400000).toISOString();

export const DEMO_POLICIES: Policy[] = [
  {
    id: 'demo-pol-1', consumer_id: 'demo', policy_number: 'FXP-26K3M9QA', product: 'home_contents',
    item_description: '45 Bellview Way, Randburg', sum_insured: 350_000, excess: 5_000,
    monthly_premium: 359, status: 'active', start_date: daysAgo(210).slice(0, 10), created_at: daysAgo(210), asset_id: 'demo-asset-home',
  },
  {
    id: 'demo-pol-3', consumer_id: 'demo', policy_number: 'FXP-26V4F8RT', product: 'vehicle',
    item_description: 'Toyota Fortuner 2020 · ABC123EC', sum_insured: 420_000, excess: 10_000,
    monthly_premium: 679, status: 'active', start_date: daysAgo(240).slice(0, 10), created_at: daysAgo(240), asset_id: 'demo-asset-car', roadside_assistance: true,
  },
  {
    id: 'demo-pol-2', consumer_id: 'demo', policy_number: 'FXP-26P7D2LX', product: 'geyser',
    item_description: '45 Bellview Way, Randburg', sum_insured: 25_000, excess: 750,
    monthly_premium: 63, status: 'active', start_date: daysAgo(90).slice(0, 10), created_at: daysAgo(90), asset_id: 'demo-asset-home',
  },
];

export const DEMO_CLAIMS: Claim[] = [
  {
    id: 'demo-clm-1', consumer_id: 'demo', policy_id: 'demo-pol-2', claim_number: 'FXC-26B8T4ZR',
    incident_type: 'Burst geyser', incident_date: daysAgo(3).slice(0, 10),
    description: 'Geyser burst overnight, water through the ceiling in the passage.',
    contractor_name: 'Sipho the Plumber',
    amount_claimed: null, assessed_amount: 14_500, amount_approved: 13_875, photos: [], status: 'approved',
    status_note: 'Approved less excess. Book a FIXA plumber to have it replaced.', created_at: daysAgo(3), updated_at: daysAgo(1),
  },
  {
    id: 'demo-clm-2', consumer_id: 'demo', policy_id: 'demo-pol-1', claim_number: 'FXC-26H1W6NE',
    incident_type: 'Power surge', incident_date: daysAgo(40).slice(0, 10),
    description: 'Fridge and TV damaged after load-shedding surge.',
    amount_claimed: null, assessed_amount: 9_200, amount_approved: 9_200, photos: [], status: 'paid',
    status_note: null, created_at: daysAgo(40), updated_at: daysAgo(31),
  },
  {
    id: 'demo-clm-3', consumer_id: 'demo', policy_id: 'demo-pol-3', claim_number: 'FXC-26Z9P2PB',
    incident_type: 'Accident / collision', incident_date: daysAgo(70).slice(0, 10),
    description: 'Rear-ended at a traffic light. Bumper and tailgate panel damaged.',
    amount_claimed: null, assessed_amount: 18_000, amount_approved: 18_000, photos: [], status: 'paid',
    status_note: 'Repaired by Zizi Panelbeaters.', created_at: daysAgo(70), updated_at: daysAgo(55),
    contractor_name: 'Zizi Panelbeaters',
  },
];
