import React, { useState } from 'react';
import { Home, ChevronRight, ShieldCheck, Wrench, Plus, Calendar, CheckCircle2, AlertCircle, Gauge } from 'lucide-react';
import { getProduct, formatRand, claimAmount, CLAIM_STATUS_LABEL, PRODUCTS, type Claim, type Policy } from '../../../lib/insurance';
import { vehicleReminders, vehicleTypeInfo, type InsuredAsset, type MaintenanceItem, type RiskScore, type ServiceLog } from '../../../lib/assets';
import { Avt } from '../../../components/Shared';
import { Scene, Technician } from '../../../components/Scenes';
import type { Screen } from '../../../types';
import { FullPage, Sheet, ScoreBar, ScoreGauge, ErrorText, head, fmtDate, InsurerBanner } from './ui';

type Tab = 'overview' | 'history' | 'insurance';
const initials = (n: string) => n.trim().split(' ').map((w) => w[0] || '').join('').slice(0, 2).toUpperCase() || '?';

export type NewLog = Omit<ServiceLog, 'id' | 'created_at' | 'consumer_id'>;

const MaintenanceRow: React.FC<{ m: MaintenanceItem }> = ({ m }) => (
  <div className="p-row">
    <Avt initials={initials(m.provider)} size={42} />
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ ...head, fontWeight: 700, fontSize: 15, color: 'var(--ink)' }}>{m.title}</div>
      <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <span>{m.provider}</span>·<span>{fmtDate(m.date)}</span>
        {m.odometer_km != null && <>· <span>{m.odometer_km.toLocaleString('en-ZA')} km</span></>}
        {m.source === 'fixa' && <span className="badge badge-teal" style={{ padding: '1px 7px', fontSize: 10 }}>via FIXA</span>}
      </div>
    </div>
    {m.amount != null && <div style={{ ...head, fontWeight: 800, fontSize: 16, color: 'var(--ink)' }}>{formatRand(m.amount)}</div>}
  </div>
);

const AddLogSheet: React.FC<{ asset: InsuredAsset; onClose: () => void; onSave: (l: NewLog) => Promise<string | null> }> = ({ asset, onClose, onSave }) => {
  const [title, setTitle] = useState('');
  const [provider, setProvider] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [odo, setOdo] = useState(asset.odometer_km ? String(asset.odometer_km) : '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const save = async () => {
    if (!title.trim()) return setErr('What was done?');
    setBusy(true);
    const e = await onSave({
      asset_id: asset.id, title: title.trim(), provider_name: provider.trim() || null, amount: Number(amount) || null,
      service_date: date, odometer_km: asset.kind === 'vehicle' ? Number(odo) || null : null,
    });
    setBusy(false);
    if (e) setErr(e); else onClose();
  };
  const ideas = asset.kind === 'vehicle' ? ['Major service', 'Oil change', 'Brake pads replaced', 'New tyres'] : ['Geyser service', 'Electrical inspection', 'Roof waterproofing', 'Gutter cleaning'];
  return (
    <Sheet title="Add a service record" onClose={onClose}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {ideas.map((i) => <button key={i} className={`chip ${title === i ? 'active' : 'inactive'}`} onClick={() => setTitle(i)}>{i}</button>)}
      </div>
      <input className="input" placeholder="What was done" value={title} onChange={(e) => setTitle(e.target.value)} />
      <input className="input" placeholder="Who did it (optional)" value={provider} onChange={(e) => setProvider(e.target.value)} />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <input className="input" type="number" inputMode="numeric" placeholder="Cost (R)" value={amount} onChange={(e) => setAmount(e.target.value)} />
        <input className="input" type="date" value={date} max={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} />
      </div>
      {asset.kind === 'vehicle' && <input className="input" type="number" inputMode="numeric" placeholder="Odometer (km)" value={odo} onChange={(e) => setOdo(e.target.value)} />}
      <ErrorText msg={err} />
      <button className="btn btn-primary btn-full" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save record'}</button>
    </Sheet>
  );
};

export const AssetProfilePage: React.FC<{
  asset: InsuredAsset;
  maintenance: MaintenanceItem[];
  risk: RiskScore;
  policies: Policy[];
  claims: Claim[];
  onClose: () => void;
  onQuote: (productId: string) => void;
  onClaim: (policyId: string) => void;
  onOpenPolicy: (p: Policy) => void;
  onOpenClaim: (c: Claim) => void;
  onAddLog: (l: NewLog) => Promise<string | null>;
  onNavigate: (s: Screen) => void;
}> = ({ asset, maintenance, risk, policies, claims, onClose, onQuote, onClaim, onOpenPolicy, onOpenClaim, onAddLog, onNavigate }) => {
  const [tab, setTab] = useState<Tab>('overview');
  const [adding, setAdding] = useState(false);
  const isVehicle = asset.kind === 'vehicle';
  const activePolicies = policies.filter((p) => p.status === 'active');
  const reminders = isVehicle ? vehicleReminders(asset, maintenance) : [];
  const mainProduct = isVehicle ? 'vehicle' : 'home_contents';
  const missingProducts = PRODUCTS.filter((p) => p.assetKind === asset.kind && !activePolicies.some((x) => x.product === p.id));

  const lastService = maintenance[0];
  const serviceScreen: Screen = isVehicle ? 'mechanic-screen' : 'plumber-screen';

  const insuranceCard = activePolicies.length ? (
    <div className="p-card">
      <div style={{ background: 'linear-gradient(120deg, var(--teal-deep), #156E73 55%, #1B8A8F)', padding: '14px 16px', color: 'white', display: 'flex', alignItems: 'center', gap: 10 }}>
        <ShieldCheck size={26} color="var(--gold)" />
        <div style={{ ...head, fontWeight: 900, fontSize: 17, letterSpacing: 1, flex: 1 }}>PUBLICON <span style={{ fontWeight: 600, fontSize: 11, letterSpacing: 3, color: 'var(--gold)' }}>INSURANCE</span></div>
      </div>
      {activePolicies.map((p) => (
        <button key={p.id} className="p-row" onClick={() => onOpenPolicy(p)} style={{ width: '100%', background: 'none', border: 'none', borderBottom: '1px solid var(--border)', cursor: 'pointer', textAlign: 'left' }}>
          <CheckCircle2 size={20} color="white" fill="var(--teal)" />
          <div style={{ flex: 1 }}>
            <div style={{ ...head, fontWeight: 800, fontSize: 15, color: 'var(--ink)' }}>{getProduct(p.product).name} Policy</div>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{p.policy_number} · renews {fmtDate(new Date(new Date(p.start_date).getTime() + 365 * 86400000).toISOString())}</div>
          </div>
          <div style={{ ...head, fontWeight: 900, fontSize: 17, color: 'var(--ink)' }}>{formatRand(p.monthly_premium)}<span style={{ fontSize: 12 }}>/m</span></div>
          <ChevronRight size={16} color="var(--text-muted)" />
        </button>
      ))}
      {risk.discountPct > 0 && (
        <div className="p-row" style={{ fontSize: 14, color: 'var(--ink)' }}>Lower premium thanks to regular FIXA servicing ({risk.discountPct}% off)</div>
      )}
      <div className="p-row">
        <button className="btn btn-ink btn-pill btn-full" style={{ color: 'white' }} onClick={() => onOpenPolicy(activePolicies[0])}>View Policy</button>
      </div>
    </div>
  ) : (
    <div className="p-card" style={{ padding: 16 }}>
      <div style={{ ...head, fontWeight: 800, fontSize: 17, color: 'var(--ink)' }}>Not insured yet</div>
      <div style={{ fontSize: 14, color: 'var(--text-secondary)', marginTop: 4 }}>
        {risk.discountPct > 0 ? `Your ${risk.label.toLowerCase()} risk score gets you ${risk.discountPct}% off.` : 'Service it through FIXA to build your risk score and lower your premium.'}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 14 }}>
        <button className="btn btn-ink btn-pill btn-full" style={{ color: 'white', flex: 1, fontSize: 17 }} onClick={() => onQuote(mainProduct)}>Activate Coverage</button>
        <Technician size={54} style={{ flexShrink: 0 }} />
      </div>
    </div>
  );

  return (
    <FullPage title={isVehicle ? 'Vehicle Profile' : 'Property Profile'} onBack={onClose}>
      {isVehicle ? (
        <>
          <div style={{ margin: '-20px -20px 0' }}><Scene kind="vehicle" height={200} /></div>
          <div className="p-card" style={{ padding: 16, marginTop: -30, position: 'relative', display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ ...head, fontWeight: 800, fontSize: 21, color: 'var(--ink)' }}>{asset.name}</div>
              <div style={{ fontSize: 16, color: 'var(--text-secondary)' }}>{[`${vehicleTypeInfo(asset.vehicle_type).emoji} ${vehicleTypeInfo(asset.vehicle_type).label}`, asset.registration, asset.year].filter(Boolean).join(' · ')}</div>
              {asset.vin && <div style={{ fontSize: 12.5, color: 'var(--text-muted)', fontFamily: 'monospace', marginTop: 2 }}>VIN {asset.vin}</div>}
              {asset.odometer_km != null && (
                <div style={{ fontSize: 15, color: 'var(--ink)', marginTop: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Gauge size={16} color="var(--gold-dark)" /> {asset.odometer_km.toLocaleString('en-ZA')} km
                </div>
              )}
            </div>
            <ScoreGauge score={risk.score} label={risk.label} color={risk.color} size={124} />
          </div>
        </>
      ) : (
        <>
          <div className="p-card" style={{ padding: 16 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div style={{ width: 44, height: 44, borderRadius: 10, background: 'var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Home size={24} color="white" /></div>
              <div>
                <div style={{ ...head, fontWeight: 800, fontSize: 22, color: 'var(--ink)' }}>Property Profile</div>
                <div style={{ fontSize: 16, color: 'var(--text-secondary)' }}>{asset.address}</div>
              </div>
            </div>
            <Scene kind="home" height={160} radius={12} style={{ marginTop: 14 }} />
          </div>
          <ScoreBar score={risk.score} label={risk.label} color={risk.color} />
        </>
      )}

      <div className="p-card">
        <div className="seg" style={{ padding: '0 8px' }}>
          <button className={tab === 'overview' ? 'active' : ''} onClick={() => setTab('overview')}>Overview</button>
          <button className={tab === 'history' ? 'active' : ''} onClick={() => setTab('history')}>{isVehicle ? 'Service History' : 'Maintenance'}</button>
          <button className={tab === 'insurance' ? 'active' : ''} onClick={() => setTab('insurance')}>Insurance</button>
        </div>

        {tab === 'overview' && (
          <>
            <div style={{ ...head, fontWeight: 800, fontSize: 18, color: 'var(--ink)', padding: '14px 16px 4px' }}>{isVehicle ? 'Last service' : 'Recent Maintenance'}</div>
            {maintenance.length === 0 && <div className="p-row" style={{ fontSize: 14, color: 'var(--text-muted)' }}>Nothing recorded yet. Jobs you complete through FIXA appear here automatically.</div>}
            {maintenance.slice(0, isVehicle ? 1 : 3).map((m) => <MaintenanceRow key={m.id} m={m} />)}
            {reminders.length > 0 && reminders.map((r) => (
              <div key={r.label} className="p-row">
                <CheckCircle2 size={20} color="white" fill="var(--teal)" />
                <span style={{ ...head, fontWeight: 700, fontSize: 15, color: 'var(--ink)', width: 100 }}>{r.label}</span>
                <div className="progress-bar" style={{ flex: 1, height: 6 }}><div className="progress-fill" style={{ width: `${r.pct}%`, background: r.pct < 20 ? 'var(--red-panic)' : undefined }} /></div>
                <span style={{ fontSize: 14, color: 'var(--text-secondary)', minWidth: 64, textAlign: 'right' }}>{r.value}</span>
              </div>
            ))}
          </>
        )}

        {tab === 'history' && (
          <>
            {maintenance.length === 0 && <div className="p-row" style={{ fontSize: 14, color: 'var(--text-muted)' }}>No records yet.</div>}
            {maintenance.map((m) => <MaintenanceRow key={m.id} m={m} />)}
            <div className="p-row">
              <button className="btn btn-secondary btn-sm btn-full" onClick={() => setAdding(true)}><Plus size={16} /> Add a service record</button>
            </div>
          </>
        )}

        {tab === 'insurance' && (
          <>
            <div style={{ ...head, fontWeight: 800, fontSize: 18, color: 'var(--ink)', padding: '14px 16px 4px' }}>Policies</div>
            {policies.length === 0 && <div className="p-row" style={{ fontSize: 14, color: 'var(--text-muted)' }}>Not insured yet.</div>}
            {policies.map((p) => (
              <button key={p.id} className="p-row" onClick={() => onOpenPolicy(p)} style={{ width: '100%', background: 'none', border: 'none', borderTop: '1px solid var(--border)', cursor: 'pointer', textAlign: 'left' }}>
                <ShieldCheck size={20} color={p.status === 'active' ? 'var(--teal)' : 'var(--text-muted)'} />
                <div style={{ flex: 1 }}>
                  <div style={{ ...head, fontWeight: 700, fontSize: 15, color: 'var(--ink)' }}>{getProduct(p.product).name} Policy</div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{p.policy_number} · excess {formatRand(p.excess)}{p.roadside_assistance ? ' · roadside' : ''} · {p.status}</div>
                </div>
                <div style={{ ...head, fontWeight: 800, fontSize: 15, color: 'var(--ink)' }}>{formatRand(p.monthly_premium)}/m</div>
                <ChevronRight size={16} color="var(--text-muted)" />
              </button>
            ))}
            <div style={{ ...head, fontWeight: 800, fontSize: 18, color: 'var(--ink)', padding: '14px 16px 4px' }}>Claims History</div>
            {claims.length === 0 && <div className="p-row" style={{ fontSize: 14, color: 'var(--text-muted)' }}>No claims. That keeps your score up.</div>}
            {claims.map((c) => (
              <button key={c.id} className="p-row" onClick={() => onOpenClaim(c)} style={{ width: '100%', background: 'none', border: 'none', borderTop: '1px solid var(--border)', cursor: 'pointer', textAlign: 'left' }}>
                <CheckCircle2 size={20} color="white" fill={c.status === 'rejected' ? 'var(--red-panic)' : 'var(--teal)'} />
                <div style={{ flex: 1 }}>
                  <div style={{ ...head, fontWeight: 700, fontSize: 15, color: 'var(--ink)' }}>{fmtDate(c.incident_date)} · {c.incident_type}</div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{c.contractor_name ? `${c.contractor_name} · ` : ''}{CLAIM_STATUS_LABEL[c.status]}</div>
                </div>
                <div style={{ ...head, fontWeight: 800, fontSize: claimAmount(c) != null ? 15 : 12, color: claimAmount(c) != null ? 'var(--ink)' : 'var(--text-muted)' }}>{claimAmount(c) != null ? formatRand(claimAmount(c)!) : 'Awaiting assessment'}</div>
                <ChevronRight size={16} color="var(--text-muted)" />
              </button>
            ))}
            {activePolicies.map((p) => (
              <div key={p.id} className="p-row">
                <button className="btn btn-gold btn-pill btn-full" onClick={() => onClaim(p.id)}>Submit a {getProduct(p.product).name} claim</button>
              </div>
            ))}
            {missingProducts.length > 0 && (
              <div className="p-row" style={{ flexWrap: 'wrap', gap: 8 }}>
                <span style={{ fontSize: 13, color: 'var(--text-secondary)', width: '100%' }}>Add more cover for this {isVehicle ? 'vehicle' : 'property'}:</span>
                {missingProducts.map((p) => <button key={p.id} className="chip inactive" onClick={() => onQuote(p.id)}>{p.emoji} {p.name}</button>)}
              </div>
            )}
          </>
        )}
      </div>

      {tab !== 'insurance' && insuranceCard}

      {/* Score explained */}
      <div className="p-card" style={{ padding: '10px 16px' }}>
        <div style={{ ...head, fontWeight: 800, fontSize: 15, color: 'var(--ink)', padding: '4px 0 6px' }}>What affects your FIXA Risk Score</div>
        {risk.factors.map((f) => (
          <div key={f.text} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, color: 'var(--ink)', padding: '5px 0' }}>
            {f.positive ? <CheckCircle2 size={17} color="white" fill="var(--teal)" /> : <AlertCircle size={17} color="var(--gold-dark)" />} {f.text}
          </div>
        ))}
      </div>

      {/* Book service / inspection */}
      <button className="p-card" onClick={() => onNavigate(serviceScreen)} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: 16, width: '100%', cursor: 'pointer', textAlign: 'left' }}>
        <ShieldCheck size={36} color="white" fill="var(--ink)" />
        <div style={{ flex: 1 }}>
          <div style={{ ...head, fontWeight: 800, fontSize: 18, color: 'var(--ink)' }}>{isVehicle ? 'Book a FIXA service' : 'Book a FIXA Inspection'}</div>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 5 }}>
            {lastService ? <><Calendar size={13} /> Last: {fmtDate(lastService.date)}</> : <><Wrench size={13} /> Verified pros near you</>}
          </div>
        </div>
        <ChevronRight size={20} color="var(--ink)" />
      </button>

      {isVehicle && <InsurerBanner />}
      {adding && <AddLogSheet asset={asset} onClose={() => setAdding(false)} onSave={onAddLog} />}
    </FullPage>
  );
};
