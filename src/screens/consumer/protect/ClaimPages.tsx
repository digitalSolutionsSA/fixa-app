import React, { useEffect, useRef, useState } from 'react';
import { Camera, Check, Loader2, Info, Wrench, Star, Home, Car } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import {
  getProduct, formatRand, CLAIM_STEPS, CLAIM_STATUS_LABEL, repairScreenFor,
  uploadClaimPhoto, deleteClaimPhotos, getClaimPhotoUrls, type Policy, type Claim,
} from '../../../lib/insurance';
import { Avt } from '../../../components/Shared';
import { Technician } from '../../../components/Scenes';
import type { Screen } from '../../../types';
import { FullPage, InsurerBanner, ErrorText, head, fmtDate } from './ui';

const MAX_PHOTOS = 6;

type Contractor = { id: string | null; name: string; trade: string; priceFrom: number; score: number | null };

const DEMO_CONTRACTORS: Record<string, Contractor[]> = {
  Plumber: [
    { id: null, name: 'Sipho the Plumber', trade: 'Plumber', priceFrom: 1200, score: 49 },
    { id: null, name: "Jason's Plumbing", trade: 'Plumber', priceFrom: 450, score: 96 },
  ],
  Mechanic: [
    { id: null, name: 'Zizi Panelbeaters', trade: 'Mechanic', priceFrom: 1500, score: 92 },
    { id: null, name: "Mike's Auto Hub", trade: 'Mechanic', priceFrom: 900, score: 88 },
  ],
  Electrician: [{ id: null, name: 'Maya Electrical', trade: 'Electrician', priceFrom: 650, score: 94 }],
  Security: [{ id: null, name: 'Shield Alarms & Gates', trade: 'Security', priceFrom: 850, score: 90 }],
  Renovation: [{ id: null, name: 'BuildRight Renovations', trade: 'Renovation', priceFrom: 2500, score: 87 }],
};

const SCREEN_TRADE: Partial<Record<Screen, string>> = {
  'plumber-screen': 'Plumber', 'electrician-screen': 'Electrician', 'mechanic-screen': 'Mechanic',
  'security-screen': 'Security', 'renovation-screen': 'Renovation',
};

async function findContractors(trade: string): Promise<Contractor[]> {
  const { data } = await supabase
    .from('profiles')
    .select('id, full_name, trade, price_from, score')
    .eq('role', 'provider')
    .ilike('trade', `%${trade}%`)
    .order('score', { ascending: false })
    .limit(4);
  return (data || []).map((r) => ({ id: r.id, name: r.full_name || 'Provider', trade: r.trade || trade, priceFrom: r.price_from || 0, score: r.score ?? null }));
}

const initials = (n: string) => n.trim().split(' ').map((w) => w[0] || '').join('').slice(0, 2).toUpperCase();

export type ClaimInput = {
  policy_id: string; incident_type: string; incident_date: string; description: string;
  amount_claimed: number; photos: string[]; contractor_id: string | null; contractor_name: string | null;
};

// ── Submit Claim ──────────────────────────────────────────────────────────────
export const SubmitClaimPage: React.FC<{
  policies: Policy[];
  initialPolicyId?: string;
  isDemo: boolean;
  consumerId?: string;
  onClose: () => void;
  onSubmit: (c: ClaimInput) => Promise<string | null>;
  onEmergency: () => void;
}> = ({ policies, initialPolicyId, isDemo, consumerId, onClose, onSubmit, onEmergency }) => {
  const active = policies.filter((p) => p.status === 'active');
  const [policyId, setPolicyId] = useState(initialPolicyId ?? active[0]?.id ?? '');
  const policy = active.find((p) => p.id === policyId);
  const product = policy ? getProduct(policy.product) : null;

  const [incident, setIncident] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [desc, setDesc] = useState('');
  const [amount, setAmount] = useState('');
  const [photos, setPhotos] = useState<{ path: string; preview: string }[]>([]);
  const [uploading, setUploading] = useState(false);
  const [contractors, setContractors] = useState<Contractor[]>([]);
  const [contractor, setContractor] = useState<Contractor | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const submitted = useRef(false);
  const photosRef = useRef(photos);
  photosRef.current = photos;

  useEffect(() => () => {
    if (!submitted.current && !isDemo) deleteClaimPhotos(photosRef.current.map((p) => p.path).filter((p) => !p.startsWith('demo/')));
  }, [isDemo]);

  // Suggest the trade that fixes this kind of damage (burst pipe → plumber, break-in → security…)
  const screenForIncident = product && incident ? repairScreenFor(product.id, incident) : null;
  const trade = (screenForIncident && SCREEN_TRADE[screenForIncident]) || product?.trade || 'Plumber';
  useEffect(() => {
    if (!product) return;
    setContractor(null);
    if (isDemo) { setContractors(DEMO_CONTRACTORS[trade] ?? []); return; }
    let live = true;
    findContractors(trade).then((c) => { if (live) setContractors(c); });
    return () => { live = false; };
  }, [product?.id, trade, isDemo]); // eslint-disable-line react-hooks/exhaustive-deps

  const addPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    setErr(''); setUploading(true);
    try {
      for (const f of Array.from(files).slice(0, MAX_PHOTOS - photos.length)) {
        const preview = URL.createObjectURL(f);
        const path = isDemo || !consumerId ? `demo/${crypto.randomUUID()}.jpg` : await uploadClaimPhoto(consumerId, f);
        setPhotos((p) => [...p, { path, preview }]);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Upload failed.');
    }
    setUploading(false);
  };

  const submit = async () => {
    setErr('');
    if (!policy) return setErr('Choose the policy you are claiming on.');
    if (!incident) return setErr('What happened?');
    if (!date || date > new Date().toISOString().slice(0, 10)) return setErr('Enter a valid incident date.');
    if (desc.trim().length < 10) return setErr('Describe what happened (a sentence or two).');
    const amt = Number(amount);
    if (!amt || amt <= 0) return setErr('Enter the estimated damage.');
    if (amt > policy.sum_insured) return setErr(`That's more than your cover of ${formatRand(policy.sum_insured)}.`);
    setBusy(true);
    const e = await onSubmit({
      policy_id: policy.id, incident_type: incident, incident_date: date, description: desc.trim(), amount_claimed: amt,
      photos: photos.map((p) => p.path).filter((p) => !p.startsWith('demo/')),
      contractor_id: contractor?.id ?? null, contractor_name: contractor?.name ?? null,
    });
    setBusy(false);
    if (e) return setErr(e);
    submitted.current = true;
    setDone(true);
  };

  if (done) {
    return (
      <FullPage title="Claim Submitted" onBack={onClose}>
        <div className="p-card scale-pop" style={{ padding: 24, textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
          <div style={{ width: 70, height: 70, borderRadius: '50%', background: 'var(--green-light)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Check size={38} color="var(--green)" />
          </div>
          <div style={{ ...head, fontWeight: 900, fontSize: 21, color: 'var(--ink)' }}>We've got your claim</div>
          <div style={{ fontSize: 15, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            An assessor will review it, usually within 48 hours.
            {contractor ? <> Once approved, <b>{contractor.name}</b> will be booked for the repair.</> : null}
          </div>
          <Technician size={90} />
          <button className="btn btn-gold btn-pill btn-full" onClick={onClose}>Done</button>
        </div>
      </FullPage>
    );
  }

  if (!active.length) {
    return (
      <FullPage title="Submit Claim" onBack={onClose}>
        <div className="empty-state"><div style={{ ...head, fontSize: 17, color: 'var(--ink)' }}>You don't have active cover yet</div>
          <div>Take out a policy first, then you can claim here.</div></div>
      </FullPage>
    );
  }

  const isVehicle = product?.assetKind === 'vehicle';

  return (
    <FullPage title="Submit Claim" onBack={onClose} right={<Info size={22} color="white" />}>
      {/* What is being claimed on */}
      <div className="p-card" style={{ padding: 16 }}>
        <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
          <div style={{ width: 40, height: 40, borderRadius: 10, background: 'var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {isVehicle ? <Car size={22} color="white" /> : <Home size={22} color="white" />}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ ...head, fontWeight: 800, fontSize: 20, color: 'var(--ink)' }}>{isVehicle ? 'Vehicle' : product?.assetKind === 'property' ? 'Property' : product?.name}</div>
            <div style={{ fontSize: 15, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{policy?.item_description}</div>
          </div>
        </div>
        {active.length > 1 && !initialPolicyId && (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
            {active.map((p) => (
              <button key={p.id} className={`chip ${policyId === p.id ? 'active' : 'inactive'}`} onClick={() => { setPolicyId(p.id); setIncident(''); }}>
                {getProduct(p.product).emoji} {getProduct(p.product).name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* What happened */}
      {product && (
        <div className="p-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {product.incidents.map((i) => (
              <button key={i} className={`chip ${incident === i ? 'active' : 'inactive'}`} onClick={() => setIncident(i)}>{i}</button>
            ))}
          </div>
          <textarea className="input" style={{ minHeight: 70, resize: 'vertical' }} value={desc} onChange={(e) => setDesc(e.target.value)}
            placeholder={isVehicle ? 'e.g. Rear-ended at a traffic light, bumper damaged.' : 'e.g. Pipe burst. The kitchen has flooded.'} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <label className="form-label" style={{ flexShrink: 0 }}>Date</label>
            <input className="input" type="date" value={date} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} />
          </div>
        </div>
      )}

      {/* Photos */}
      <div className="p-card" style={{ padding: 16 }}>
        <div style={{ ...head, fontWeight: 800, fontSize: 18, color: 'var(--ink)', marginBottom: 12 }}>Upload Photos of Damage</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
          {photos.map((p) => (
            <img key={p.path} src={p.preview} alt="" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 10 }} />
          ))}
          {photos.length < MAX_PHOTOS && (
            <button onClick={() => fileRef.current?.click()} disabled={uploading}
              style={{ aspectRatio: '1', borderRadius: 10, border: '2px dashed var(--border)', background: 'var(--bg)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, cursor: 'pointer', color: 'var(--text-muted)', fontSize: 12 }}>
              {uploading ? <Loader2 size={22} color="var(--teal)" style={{ animation: 'spin 0.8s linear infinite' }} /> : <><Camera size={24} />Add photo</>}
            </button>
          )}
        </div>
        <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { addPhotos(e.target.files); e.target.value = ''; }} />
      </div>

      {/* Assign contractor */}
      <div className="p-card">
        <div style={{ ...head, fontWeight: 800, fontSize: 18, color: 'var(--ink)', padding: '14px 16px 4px' }}>Assign Contractor</div>
        <div style={{ fontSize: 13, color: 'var(--text-secondary)', padding: '0 16px 8px' }}>Pick a verified FIXA pro to do the repair once your claim is approved.</div>
        {contractors.length === 0 && <div className="p-row" style={{ fontSize: 13, color: 'var(--text-muted)' }}>No {trade.toLowerCase()} pros found nearby yet. You can choose one later.</div>}
        {contractors.map((c) => {
          const sel = contractor?.name === c.name;
          return (
            <button key={c.name} className="p-row" onClick={() => setContractor(sel ? null : c)}
              style={{ width: '100%', border: 'none', borderTop: '1px solid var(--border)', background: sel ? 'var(--teal-light)' : 'white', cursor: 'pointer', textAlign: 'left' }}>
              <Avt initials={initials(c.name)} size={46} />
              <div style={{ flex: 1 }}>
                <div style={{ ...head, fontWeight: 800, fontSize: 16, color: 'var(--ink)' }}>{c.name}</div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  {c.score != null && <span className="badge badge-teal" style={{ padding: '1px 7px' }}>{c.score}</span>}
                  <Star size={13} fill="var(--yellow)" color="var(--yellow)" /> {c.trade}
                </div>
              </div>
              {c.priceFrom > 0 && <div style={{ fontSize: 14, color: 'var(--ink)' }}>From <b>{formatRand(c.priceFrom)}</b></div>}
              <div style={{ width: 22, height: 22, borderRadius: '50%', border: `2px solid ${sel ? 'var(--teal)' : 'var(--border)'}`, background: sel ? 'var(--teal)' : 'white', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {sel && <Check size={14} color="white" />}
              </div>
            </button>
          );
        })}
      </div>

      {/* Estimate + submit */}
      <div className="p-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 17, color: 'var(--ink)', flex: 1 }}>Estimated damage:</span>
          <span style={{ ...head, fontWeight: 900, fontSize: 22, color: 'var(--ink)' }}>R</span>
          <input className="input" type="number" inputMode="numeric" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="9 500"
            style={{ width: 130, ...head, fontWeight: 900, fontSize: 20 }} />
        </div>
        {policy && Number(amount) > 0 && (
          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            Estimated payout after your {formatRand(policy.excess)} excess: <b style={{ color: 'var(--green)' }}>{formatRand(Math.max(0, Number(amount) - policy.excess))}</b>
          </div>
        )}
        <ErrorText msg={err} />
        <button className="btn btn-gold btn-pill btn-full btn-lg" style={{ fontSize: 19 }} onClick={submit} disabled={busy || uploading}>
          {busy ? 'Submitting…' : 'Submit Claim'}
        </button>
      </div>

      <InsurerBanner onEmergency={onEmergency} />
    </FullPage>
  );
};

// ── Track Claim ───────────────────────────────────────────────────────────────
export const ClaimDetailPage: React.FC<{
  claim: Claim;
  policy?: Policy;
  isDemo: boolean;
  onClose: () => void;
  onRepair: (screen: Screen) => void;
}> = ({ claim, policy, isDemo, onClose, onRepair }) => {
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => { if (!isDemo) getClaimPhotoUrls(claim.photos).then(setUrls); }, [claim.photos, isDemo]);
  const product = policy ? getProduct(policy.product) : null;
  const rejected = claim.status === 'rejected';
  const reached = CLAIM_STEPS.findIndex((s) => s.status === claim.status);
  const repair = product && (claim.status === 'approved' || claim.status === 'paid') ? repairScreenFor(product.id, claim.incident_type) : null;

  return (
    <FullPage title="Track Claim" onBack={onClose}>
      <div className="p-card" style={{ padding: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: 28 }}>{product?.emoji ?? '📄'}</span>
          <div style={{ flex: 1 }}>
            <div style={{ ...head, fontWeight: 800, fontSize: 18, color: 'var(--ink)' }}>{claim.incident_type}</div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{claim.claim_number} · {policy?.item_description}</div>
          </div>
          <span className={`badge ${rejected ? 'badge-red' : claim.status === 'in_review' ? 'badge-yellow' : 'badge-green'}`}>{CLAIM_STATUS_LABEL[claim.status]}</span>
        </div>

        {!rejected ? (
          <div style={{ display: 'flex', alignItems: 'flex-start', marginTop: 18 }}>
            {CLAIM_STEPS.map((s, i) => {
              const done = i <= reached;
              return (
                <div key={s.status} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', position: 'relative' }}>
                  {i > 0 && <div style={{ position: 'absolute', top: 12, right: '50%', width: '100%', height: 3, background: done ? 'var(--teal)' : 'var(--border)' }} />}
                  <div style={{ width: 26, height: 26, borderRadius: '50%', zIndex: 1, background: done ? 'var(--teal)' : 'white', border: `2px solid ${done ? 'var(--teal)' : 'var(--border)'}`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {done && <Check size={15} color="white" />}
                  </div>
                  <div style={{ fontSize: 12, marginTop: 6, fontWeight: 700, color: done ? 'var(--teal)' : 'var(--text-muted)' }}>{s.label}</div>
                </div>
              );
            })}
          </div>
        ) : (
          <div style={{ marginTop: 14, padding: 12, borderRadius: 10, background: 'var(--red-light)', fontSize: 14 }}>This claim was declined.</div>
        )}
      </div>

      {claim.status_note && (
        <div className="p-card" style={{ padding: 14, background: 'var(--teal-light)', borderColor: 'transparent', fontSize: 14, lineHeight: 1.5 }}>
          <b>Assessor note:</b> {claim.status_note}
        </div>
      )}

      {(claim.contractor_name || repair) && (
        <div className="p-card">
          {claim.contractor_name && (
            <div className="p-row">
              <Wrench size={22} color="var(--teal)" />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Repair by</div>
                <div style={{ ...head, fontWeight: 800, fontSize: 17, color: 'var(--ink)' }}>{claim.contractor_name}</div>
              </div>
            </div>
          )}
          {repair && (
            <div className="p-row">
              <button className="btn btn-accent btn-pill btn-full" onClick={() => onRepair(repair)}>
                <Wrench size={18} /> {claim.contractor_name ? 'Book the repair' : 'Book a FIXA pro to repair it'}
              </button>
            </div>
          )}
        </div>
      )}

      <div className="p-card" style={{ padding: '6px 16px' }}>
        {[
          ['Lodged', fmtDate(claim.created_at)],
          ['Incident date', fmtDate(claim.incident_date)],
          ['Amount claimed', formatRand(claim.amount_claimed)],
          ...(claim.amount_approved != null ? [['Approved payout', formatRand(claim.amount_approved)]] : []),
        ].map(([k, v]) => (
          <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '9px 0', fontSize: 15, borderBottom: '1px solid var(--border)' }}>
            <span style={{ color: 'var(--text-secondary)' }}>{k}</span><b style={{ color: 'var(--ink)' }}>{v}</b>
          </div>
        ))}
        <div style={{ fontSize: 14, color: 'var(--text-secondary)', lineHeight: 1.5, padding: '10px 0' }}>{claim.description}</div>
      </div>

      {urls.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
          {urls.map((u) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt="" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 10 }} /></a>)}
        </div>
      )}
    </FullPage>
  );
};
