import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, ChevronRight, Loader2, FileText } from 'lucide-react';
import { useApp } from '../../../contexts/AppContext';
import { AppHeader, ConsumerNav } from '../../../components/Shared';
import { Scene } from '../../../components/Scenes';
import {
  PRODUCTS, DEMO_POLICIES, DEMO_CLAIMS, CLAIM_STATUS_LABEL, ROADSIDE_COVERS, ROADSIDE_MONTHLY, INSURER_NAME, getProduct, formatRand, claimAmount,
  getPolicies, getClaims, createPolicy, cancelPolicy, submitClaim, type Policy, type Claim,
} from '../../../lib/insurance';
import {
  DEMO_ASSETS, DEMO_LOGS, getAssets, getServiceLogs, getCompletedJobs, createAsset, updateAsset, addServiceLog,
  maintenanceFor, riskScore, assetTitle, getAssetPhotoUrls, vehicleTypeInfo, isValidVin, normaliseVin,
  type InsuredAsset, type ServiceLog, type RiskScore, type AssetKind, type VehicleType,
} from '../../../lib/assets';
import type { DbJob } from '../../../lib/jobs';
import { QuotePage, type BuyInput } from './QuotePage';
import { SubmitClaimPage, ClaimDetailPage, type ClaimInput } from './ClaimPages';
import { AssetProfilePage, type NewLog } from './AssetProfile';
import {
  ProductCard, PolicyCard, EmergencyCard, InsurerBanner, CheckItem, ScoreShield, Sheet, ErrorText, VehicleTypePicker, head, fmtDate,
} from './ui';

type Tab = 'policies' | 'cover' | 'claims';

function claimBadge(s: Claim['status']) {
  if (s === 'paid' || s === 'approved') return 'badge-green';
  if (s === 'rejected') return 'badge-red';
  if (s === 'in_review') return 'badge-yellow';
  return 'badge-teal';
}

// ── Policy details + cancel ──────────────────────────────────────────────────
const Rows: React.FC<{ rows: (string | null | undefined)[][] }> = ({ rows }) => (
  <div className="p-card" style={{ padding: '4px 16px' }}>
    {rows.filter((r) => r[1]).map(([k, v]) => (
      <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '9px 0', fontSize: 14, borderBottom: '1px solid var(--border)' }}>
        <span style={{ color: 'var(--text-secondary)' }}>{k}</span><b style={{ color: 'var(--ink)', textAlign: 'right', wordBreak: 'break-all' }}>{v}</b>
      </div>
    ))}
  </div>
);

const PolicySheet: React.FC<{ policy: Policy; asset?: InsuredAsset | null; isDemo: boolean; onClose: () => void; onCancel: () => Promise<string | null>; onClaim: () => void }> = ({ policy, asset, isDemo, onClose, onCancel, onClaim }) => {
  const product = getProduct(policy.product);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  useEffect(() => { if (!isDemo && asset?.photos?.length) getAssetPhotoUrls(asset.photos).then(setPhotoUrls); }, [asset?.photos, isDemo]);
  const active = policy.status === 'active';
  const isVehicle = asset?.kind === 'vehicle';
  return (
    <Sheet title={`${product.emoji} ${product.name} Policy`} onClose={onClose}>
      {isVehicle && asset && (
        <>
          <div style={{ ...head, fontWeight: 800, fontSize: 16, color: 'var(--ink)' }}>{vehicleTypeInfo(asset.vehicle_type).emoji} Insured vehicle</div>
          <Rows rows={[
            ['Type', vehicleTypeInfo(asset.vehicle_type).label], ['Make & model', asset.name], ['Year', asset.year ? String(asset.year) : null],
            ['Registration', asset.registration], ['VIN', asset.vin], ['Odometer', asset.odometer_km != null ? `${asset.odometer_km.toLocaleString('en-ZA')} km` : null],
            ['Kept at', asset.address],
          ]} />
          {photoUrls.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
              {photoUrls.map((u) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 8 }} /></a>)}
            </div>
          )}
        </>
      )}
      <div style={{ ...head, fontWeight: 800, fontSize: 16, color: 'var(--ink)' }}>Policy details</div>
      <div className="p-card" style={{ padding: '4px 16px' }}>
        {[
          ['Policy number', policy.policy_number], ...(isVehicle ? [] : [['Insured', policy.item_description]]), ['Sum insured', formatRand(policy.sum_insured)],
          ['Excess per claim', formatRand(policy.excess)], ['Premium', `${formatRand(policy.monthly_premium)}/month`],
          ...(product.assetKind === 'vehicle' ? [['Roadside assistance', policy.roadside_assistance ? `Yes (incl. ${formatRand(ROADSIDE_MONTHLY)}/m)` : 'Not added']] : []),
          ['Start date', fmtDate(policy.start_date)], ['Status', policy.status],
        ].map(([k, v]) => (
          <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '9px 0', fontSize: 14, borderBottom: '1px solid var(--border)' }}>
            <span style={{ color: 'var(--text-secondary)' }}>{k}</span><b style={{ color: 'var(--ink)', textAlign: 'right' }}>{v}</b>
          </div>
        ))}
      </div>
      <div>
        {product.covers.map((c) => <CheckItem key={c}>{c}</CheckItem>)}
        {policy.roadside_assistance && ROADSIDE_COVERS.map((c) => <CheckItem key={c}>{c}</CheckItem>)}
      </div>
      {policy.roadside_assistance && (
        <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Roadside assistance and towing are provided through {INSURER_NAME}'s approved partners.</div>
      )}
      {active && <button className="btn btn-gold btn-pill btn-full" onClick={onClaim}>Submit a Claim</button>}
      {active && !confirm && <button className="btn btn-secondary btn-full" style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }} onClick={() => setConfirm(true)}>Cancel policy</button>}
      {active && confirm && (
        <div className="card" style={{ background: 'var(--red-light)', borderColor: 'var(--red-light)' }}>
          <div style={{ fontSize: 13, marginBottom: 10 }}>Cancel this policy? You won't be covered for anything that happens after today.</div>
          <ErrorText msg={err} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 6 }}>
            <button className="btn btn-sm btn-secondary" onClick={() => setConfirm(false)}>Keep cover</button>
            <button className="btn btn-sm btn-danger" disabled={busy} onClick={async () => { setBusy(true); const e = await onCancel(); setBusy(false); if (e) setErr(e); }}>
              {busy ? 'Cancelling…' : 'Yes, cancel'}
            </button>
          </div>
        </div>
      )}
    </Sheet>
  );
};

// ── Add property / vehicle ───────────────────────────────────────────────────
const AddAssetSheet: React.FC<{ onClose: () => void; onSave: (a: Omit<InsuredAsset, 'id' | 'created_at' | 'consumer_id'>) => Promise<string | null> }> = ({ onClose, onSave }) => {
  const [kind, setKind] = useState<AssetKind>('property');
  const [name, setName] = useState('');
  const [year, setYear] = useState('');
  const [reg, setReg] = useState('');
  const [odo, setOdo] = useState('');
  const [address, setAddress] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType>('car');
  const [vin, setVin] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const save = async () => {
    setErr('');
    if (kind === 'property' && !address.trim()) return setErr('Enter the address.');
    if (kind === 'vehicle' && !name.trim()) return setErr('Enter the make and model.');
    if (kind === 'vehicle' && vin.trim() && !isValidVin(vin)) return setErr('That VIN doesn\'t look right. It is 11 to 17 letters and numbers.');
    setBusy(true);
    const e = await onSave({
      kind, name: kind === 'property' ? (name.trim() || 'Home') : name.trim(), address: address.trim() || null,
      year: kind === 'vehicle' ? Number(year) || null : null, registration: kind === 'vehicle' ? reg.trim().toUpperCase() || null : null,
      odometer_km: kind === 'vehicle' ? Number(odo) || null : null,
      ...(kind === 'vehicle' ? { vehicle_type: vehicleType, vin: vin.trim() ? normaliseVin(vin) : null, photos: [] } : {}),
    });
    setBusy(false);
    if (e) setErr(e); else onClose();
  };
  return (
    <Sheet title="Add to My Home & Car" onClose={onClose}>
      <div className="tab-row">
        <button className={`tab-btn ${kind === 'property' ? 'active' : ''}`} onClick={() => setKind('property')}>🏠 Property</button>
        <button className={`tab-btn ${kind === 'vehicle' ? 'active' : ''}`} onClick={() => setKind('vehicle')}>🚗 Vehicle</button>
      </div>
      {kind === 'property' ? (
        <>
          <input className="input" placeholder="Address, e.g. 45 Bellview Way, Randburg" value={address} onChange={(e) => setAddress(e.target.value)} />
          <input className="input" placeholder="Name (optional), e.g. Home, Holiday flat" value={name} onChange={(e) => setName(e.target.value)} />
        </>
      ) : (
        <>
          <VehicleTypePicker value={vehicleType} onChange={setVehicleType} />
          <input className="input" placeholder="Make & model, e.g. Toyota Fortuner" value={name} onChange={(e) => setName(e.target.value)} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <input className="input" placeholder="Year" inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value)} />
            <input className="input" placeholder="Registration" value={reg} onChange={(e) => setReg(e.target.value)} />
          </div>
          <input className="input" placeholder="VIN number (17 characters)" autoCapitalize="characters" maxLength={20} value={vin} onChange={(e) => setVin(e.target.value.toUpperCase())} style={{ fontFamily: 'monospace', letterSpacing: 1 }} />
          <input className="input" placeholder="Odometer (km)" inputMode="numeric" value={odo} onChange={(e) => setOdo(e.target.value)} />
        </>
      )}
      <ErrorText msg={err} />
      <button className="btn btn-primary btn-full" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
    </Sheet>
  );
};

// ── Main Protect tab ─────────────────────────────────────────────────────────
export const InsuranceScreen: React.FC = () => {
  const { navigate, isDemo, currentUser } = useApp();
  const uid = currentUser?.id;
  const firstName = currentUser?.name?.trim().split(' ')[0] || 'there';

  const [policies, setPolicies] = useState<Policy[]>(isDemo ? DEMO_POLICIES : []);
  const [claims, setClaims] = useState<Claim[]>(isDemo ? DEMO_CLAIMS : []);
  const [assets, setAssets] = useState<InsuredAsset[]>(isDemo ? DEMO_ASSETS : []);
  const [logs, setLogs] = useState<ServiceLog[]>(isDemo ? DEMO_LOGS : []);
  const [jobs, setJobs] = useState<DbJob[]>([]);
  const [loading, setLoading] = useState(!isDemo);
  const [tab, setTab] = useState<Tab | null>(null);
  const [toast, setToast] = useState('');

  const [quote, setQuote] = useState<{ productId: string; assetId?: string | null } | null>(null);
  const [claimFor, setClaimFor] = useState<{ policyId?: string } | null>(null);
  const [openClaim, setOpenClaim] = useState<Claim | null>(null);
  const [openPolicy, setOpenPolicy] = useState<Policy | null>(null);
  const [openAssetId, setOpenAssetId] = useState<string | null>(null);
  const [addingAsset, setAddingAsset] = useState(false);

  const load = useCallback(async () => {
    if (isDemo || !uid) { setLoading(false); return; }
    setLoading(true);
    const [p, c, a, l, j] = await Promise.all([getPolicies(uid), getClaims(uid), getAssets(uid), getServiceLogs(uid), getCompletedJobs(uid)]);
    setPolicies(p); setClaims(c); setAssets(a); setLogs(l); setJobs(j); setLoading(false);
  }, [isDemo, uid]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 3000); return () => clearTimeout(t); }, [toast]);

  const activePolicies = policies.filter((p) => p.status === 'active');
  const currentTab: Tab = tab ?? (activePolicies.length ? 'policies' : 'cover');
  const policyById = useMemo(() => Object.fromEntries(policies.map((p) => [p.id, p])), [policies]);

  const maintenanceById = useMemo(() => Object.fromEntries(assets.map((a) => [a.id, maintenanceFor(a, jobs, logs)])), [assets, jobs, logs]);
  const scores = useMemo<Record<string, RiskScore>>(
    () => Object.fromEntries(assets.map((a) => [a.id, riskScore(a, maintenanceById[a.id] ?? [], claims, policies)])),
    [assets, maintenanceById, claims, policies],
  );

  // ── actions ──
  const saveAsset = async (a: Omit<InsuredAsset, 'id' | 'created_at' | 'consumer_id'>): Promise<InsuredAsset | string> => {
    if (isDemo || !uid) {
      const asset: InsuredAsset = { ...a, id: `demo-asset-${Date.now()}`, consumer_id: 'demo', created_at: new Date().toISOString() };
      setAssets((s) => [...s, asset]);
      return asset;
    }
    const { asset, error } = await createAsset({ ...a, consumer_id: uid });
    if (error || !asset) return error ?? 'Could not save.';
    setAssets((s) => [...s, asset]);
    return asset;
  };

  const buy = async (input: BuyInput) => {
    if (!quote) return null;
    const product = getProduct(quote.productId);
    let assetId = input.asset_id;
    if (input.newAsset) {
      const r = await saveAsset(input.newAsset);
      if (typeof r === 'string') return r;
      assetId = r.id;
    }
    if (assetId && input.assetPatch) {
      if (!isDemo && uid) { const { error } = await updateAsset(assetId, input.assetPatch); if (error) return error; }
      const id = assetId;
      setAssets((s) => s.map((a) => (a.id === id ? { ...a, ...input.assetPatch } : a)));
    }
    const body = {
      product: product.id, item_description: input.item_description, sum_insured: input.sum_insured, excess: input.excess,
      monthly_premium: input.monthly_premium, asset_id: assetId, roadside_assistance: input.roadside_assistance,
    };
    if (isDemo || !uid) {
      setPolicies((s) => [{ ...body, id: `demo-${Date.now()}`, consumer_id: 'demo', policy_number: `FXP-DEMO${Math.floor(Math.random() * 9000 + 1000)}`, status: 'active', start_date: new Date().toISOString().slice(0, 10), created_at: new Date().toISOString() }, ...s]);
    } else {
      const { policy, error } = await createPolicy({ consumer_id: uid, ...body });
      if (error || !policy) return error ?? 'Could not activate cover.';
      setPolicies((s) => [policy, ...s]);
    }
    setQuote(null); setTab('policies'); setToast(`You're covered! ${product.name} is active.`);
    return null;
  };

  const lodge = async (c: ClaimInput) => {
    if (isDemo || !uid) {
      const now = new Date().toISOString();
      setClaims((s) => [{ ...c, id: `demo-${Date.now()}`, consumer_id: 'demo', claim_number: `FXC-DEMO${Math.floor(Math.random() * 9000 + 1000)}`, amount_claimed: null, assessed_amount: null, amount_approved: null, status: 'submitted', status_note: null, created_at: now, updated_at: now }, ...s]);
      return null;
    }
    const { claim, error } = await submitClaim({ consumer_id: uid, ...c });
    if (error || !claim) return error ?? 'Could not submit claim.';
    setClaims((s) => [claim, ...s]);
    return null;
  };

  const cancel = async (p: Policy) => {
    if (!isDemo) { const { error } = await cancelPolicy(p.id); if (error) return error; }
    setPolicies((s) => s.map((x) => (x.id === p.id ? { ...x, status: 'cancelled' } : x)));
    setOpenPolicy(null); setToast('Policy cancelled.');
    return null;
  };

  const addLog = async (l: NewLog) => {
    if (isDemo || !uid) {
      setLogs((s) => [{ ...l, id: `demo-log-${Date.now()}`, consumer_id: 'demo', created_at: new Date().toISOString() }, ...s]);
      return null;
    }
    const { log, error } = await addServiceLog({ ...l, consumer_id: uid });
    if (error || !log) return error ?? 'Could not save.';
    setLogs((s) => [log, ...s]);
    return null;
  };

  const openAsset = assets.find((a) => a.id === openAssetId) ?? null;
  const assetPolicies = (a: InsuredAsset) => policies.filter((p) => p.asset_id === a.id);
  const assetClaims = (a: InsuredAsset) => { const ids = new Set(assetPolicies(a).map((p) => p.id)); return claims.filter((c) => ids.has(c.policy_id)); };
  const policyScore = (p: Policy) => (p.asset_id && scores[p.asset_id] ? scores[p.asset_id].score : null);

  const home = PRODUCTS.find((p) => p.id === 'home_contents')!;
  const vehicle = PRODUCTS.find((p) => p.id === 'vehicle')!;
  const others = PRODUCTS.filter((p) => p.id !== 'home_contents' && p.id !== 'vehicle');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      <AppHeader title="Insurance" gold />

      <div className="screen">
        <div className="screen-content">
          <div>
            <div style={{ ...head, fontWeight: 900, fontSize: 22, color: 'var(--ink)' }}>Get Complete Protection, {firstName}!</div>
            <div style={{ fontSize: 16, color: 'var(--text-secondary)', marginTop: 2 }}>Choose the coverage you need below.</div>
          </div>

          {/* My Home & Car */}
          <div>
            <div className="section-row">
              <div className="section-title" style={{ marginBottom: 0 }}>My Home &amp; Car</div>
              <button onClick={() => setAddingAsset(true)} style={{ ...head, fontWeight: 800, fontSize: 13, color: 'var(--teal)', background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 3 }}><Plus size={15} /> Add</button>
            </div>
            <div className="chip-scroll" style={{ gap: 12, padding: '2px 2px 6px' }}>
              {assets.map((a) => (
                <button key={a.id} className="p-card" onClick={() => setOpenAssetId(a.id)} style={{ minWidth: 200, maxWidth: 200, padding: 0, textAlign: 'left', cursor: 'pointer', flexShrink: 0 }}>
                  <Scene kind={a.kind === 'vehicle' ? 'vehicle' : 'home'} height={92}>
                    {scores[a.id] && <div style={{ position: 'absolute', right: 8, top: 6 }}><ScoreShield score={scores[a.id].score} size={38} /></div>}
                  </Scene>
                  <div style={{ padding: '10px 12px' }}>
                    <div style={{ ...head, fontWeight: 800, fontSize: 15, color: 'var(--ink)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.kind === 'vehicle' ? assetTitle(a) : a.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{a.kind === 'vehicle' ? a.registration : a.address}</div>
                    <div style={{ fontSize: 12, color: 'var(--teal)', fontWeight: 800, marginTop: 4, display: 'flex', alignItems: 'center' }}>{a.kind === 'vehicle' ? 'Vehicle' : 'Property'} profile <ChevronRight size={14} /></div>
                  </div>
                </button>
              ))}
              <button onClick={() => setAddingAsset(true)} className="p-card" style={{ minWidth: 150, maxWidth: 150, flexShrink: 0, cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, color: 'var(--teal)', borderStyle: 'dashed', minHeight: 170 }}>
                <Plus size={28} />
                <span style={{ ...head, fontWeight: 800, fontSize: 14, textAlign: 'center' }}>Add property<br />or vehicle</span>
              </button>
            </div>
          </div>

          <div className="p-card">
            <div className="seg" style={{ padding: '0 8px' }}>
              <button className={currentTab === 'policies' ? 'active' : ''} onClick={() => setTab('policies')}>My Policies</button>
              <button className={currentTab === 'cover' ? 'active' : ''} onClick={() => setTab('cover')}>Get Cover</button>
              <button className={currentTab === 'claims' ? 'active' : ''} onClick={() => setTab('claims')}>Claims{claims.length ? ` (${claims.length})` : ''}</button>
            </div>
          </div>

          {loading && (
            <div className="p-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 28 }}>
              <Loader2 size={20} color="var(--teal)" style={{ animation: 'spin 0.8s linear infinite' }} />
              <span style={{ fontSize: 14, color: 'var(--text-secondary)' }}>Loading…</span>
            </div>
          )}

          {/* Get cover */}
          {!loading && currentTab === 'cover' && (
            <>
              <ProductCard product={home} onClick={() => setQuote({ productId: home.id })} />
              <ProductCard product={vehicle} onClick={() => setQuote({ productId: vehicle.id })} />
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
                {others.map((p) => <ProductCard key={p.id} product={p} compact onClick={() => setQuote({ productId: p.id })} />)}
              </div>
              <div style={{ padding: '0 4px' }}>
                <CheckItem>Full coverage for home and car</CheckItem>
                <CheckItem><b>Lower premiums</b> <span style={{ fontSize: 13 }}>when repairs are done via FIXA</span></CheckItem>
                <CheckItem>Quick &amp; easy claims</CheckItem>
                <CheckItem>Repairs by verified FIXA service providers</CheckItem>
              </div>
              <InsurerBanner onEmergency={() => navigate('consumer-safety')} />
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Quotes are indicative and subject to underwriting and the full policy wording.</div>
            </>
          )}

          {/* My policies */}
          {!loading && currentTab === 'policies' && (
            <>
              {policies.length === 0 && (
                <div className="p-card" style={{ padding: 18, textAlign: 'center' }}>
                  <div style={{ ...head, fontWeight: 800, fontSize: 17, color: 'var(--ink)' }}>No policies yet</div>
                  <div style={{ fontSize: 14, color: 'var(--text-secondary)', margin: '6px 0 14px' }}>Get covered in minutes, with no paperwork.</div>
                  <button className="btn btn-gold btn-pill" onClick={() => setTab('cover')}>Get a quote</button>
                </div>
              )}
              {policies.map((p) => (
                <PolicyCard key={p.id} policy={p} product={getProduct(p.product)} title={`${getProduct(p.product).name} Policy`}
                  subtitle={p.item_description} score={policyScore(p)}
                  onOpen={() => setOpenPolicy(p)} onClaim={() => setClaimFor({ policyId: p.id })} />
              ))}
              <EmergencyCard onTow={() => navigate('mechanic-screen')} onHome={() => navigate('consumer-safety')} />
            </>
          )}

          {/* Claims */}
          {!loading && currentTab === 'claims' && (
            <>
              {activePolicies.length > 0 && (
                <button className="btn btn-gold btn-pill btn-full btn-lg" onClick={() => setClaimFor({})}><FileText size={20} /> Submit a Claim</button>
              )}
              {claims.length === 0 ? (
                <div className="p-card" style={{ padding: 18, textAlign: 'center', color: 'var(--text-secondary)', fontSize: 14 }}>
                  No claims yet. When something goes wrong, claim here and track it to payout.
                </div>
              ) : (
                <div className="p-card">
                  {claims.map((c) => {
                    const p = policyById[c.policy_id];
                    return (
                      <button key={c.id} className="p-row" onClick={() => setOpenClaim(c)} style={{ width: '100%', background: 'none', border: 'none', borderBottom: '1px solid var(--border)', cursor: 'pointer', textAlign: 'left' }}>
                        <span style={{ fontSize: 26 }}>{p ? getProduct(p.product).emoji : '📄'}</span>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ ...head, fontWeight: 800, fontSize: 15, color: 'var(--ink)' }}>{c.incident_type}</div>
                          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{c.claim_number} · {fmtDate(c.created_at)}</div>
                          <span className={`badge ${claimBadge(c.status)}`} style={{ marginTop: 5 }}>{CLAIM_STATUS_LABEL[c.status]}</span>
                        </div>
                        <div style={{ ...head, fontWeight: 800, fontSize: claimAmount(c) != null ? 16 : 12, color: claimAmount(c) != null ? 'var(--ink)' : 'var(--text-muted)' }}>{claimAmount(c) != null ? formatRand(claimAmount(c)!) : 'Awaiting assessment'}</div>
                        <ChevronRight size={16} color="var(--text-muted)" />
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {toast && (
        <div className="fade-in" style={{ position: 'fixed', left: 16, right: 16, bottom: 'calc(var(--nav-h) + env(safe-area-inset-bottom) + 12px)', background: 'var(--ink)', color: 'white', padding: '12px 16px', borderRadius: 12, fontSize: 14, fontWeight: 700, zIndex: 1100, textAlign: 'center' }}>
          {toast}
        </div>
      )}

      {openAsset && (
        <AssetProfilePage asset={openAsset} maintenance={maintenanceById[openAsset.id] ?? []} risk={scores[openAsset.id]}
          policies={assetPolicies(openAsset)} claims={assetClaims(openAsset)}
          onClose={() => setOpenAssetId(null)}
          onQuote={(productId) => setQuote({ productId, assetId: openAsset.id })}
          onClaim={(policyId) => setClaimFor({ policyId })}
          onOpenPolicy={setOpenPolicy}
          onOpenClaim={setOpenClaim}
          onAddLog={addLog}
          onNavigate={navigate} />
      )}
      {quote && (
        <QuotePage product={getProduct(quote.productId)} assets={assets} scores={scores} initialAssetId={quote.assetId}
          isDemo={isDemo} consumerId={uid} onClose={() => setQuote(null)} onBuy={buy} />
      )}
      {claimFor && (
        <SubmitClaimPage policies={policies} initialPolicyId={claimFor.policyId} isDemo={isDemo} consumerId={uid}
          onClose={() => { setClaimFor(null); setTab('claims'); }} onSubmit={lodge} onEmergency={() => navigate('consumer-safety')} />
      )}
      {openClaim && (
        <ClaimDetailPage claim={openClaim} policy={policyById[openClaim.policy_id]} isDemo={isDemo}
          onClose={() => setOpenClaim(null)} onRepair={(s) => { setOpenClaim(null); navigate(s); }} />
      )}
      {openPolicy && (
        <PolicySheet policy={openPolicy} asset={assets.find((a) => a.id === openPolicy.asset_id)} isDemo={isDemo} onClose={() => setOpenPolicy(null)} onCancel={() => cancel(openPolicy)}
          onClaim={() => { const id = openPolicy.id; setOpenPolicy(null); setClaimFor({ policyId: id }); }} />
      )}
      {addingAsset && (
        <AddAssetSheet onClose={() => setAddingAsset(false)}
          onSave={async (a) => { const r = await saveAsset(a); if (typeof r === 'string') return r; setOpenAssetId(r.id); return null; }} />
      )}

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      <ConsumerNav />
    </div>
  );
};
