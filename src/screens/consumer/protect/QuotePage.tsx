import React, { useMemo, useState } from 'react';
import { Info, Sparkles } from 'lucide-react';
import { EXCESS_OPTIONS, formatRand, quotePremium, type InsuranceProduct } from '../../../lib/insurance';
import { assetTitle, type InsuredAsset, type RiskScore } from '../../../lib/assets';
import { Scene, Technician } from '../../../components/Scenes';
import { FullPage, CheckItem, ErrorText, head } from './ui';

export type BuyInput = {
  item_description: string;
  sum_insured: number;
  excess: number;
  monthly_premium: number;
  asset_id: string | null;
  newAsset: Omit<InsuredAsset, 'id' | 'created_at' | 'consumer_id'> | null;
};

const TITLES: Record<string, string> = {
  vehicle: 'Insure Your Vehicle', home_contents: 'Insure Your Home', buildings: 'Insure Your Building',
  gadget: 'Insure Your Gadgets', geyser: 'Geyser & Plumbing Cover',
};

export const QuotePage: React.FC<{
  product: InsuranceProduct;
  assets: InsuredAsset[];
  scores: Record<string, RiskScore>;
  initialAssetId?: string | null;
  onClose: () => void;
  onBuy: (input: BuyInput) => Promise<string | null>;
}> = ({ product, assets, scores, initialAssetId, onClose, onBuy }) => {
  const kindAssets = product.assetKind ? assets.filter((a) => a.kind === product.assetKind) : [];
  const [assetId, setAssetId] = useState<string | null>(initialAssetId ?? kindAssets[0]?.id ?? null);
  const asset = kindAssets.find((a) => a.id === assetId) ?? null;

  // New asset / item details
  const [name, setName] = useState('');
  const [year, setYear] = useState('');
  const [reg, setReg] = useState('');
  const [address, setAddress] = useState('');

  const [sum, setSum] = useState(product.defaultSum);
  const [excessIdx, setExcessIdx] = useState(1);
  const [adjust, setAdjust] = useState(false);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const risk = asset ? scores[asset.id] : undefined;
  const discount = risk?.discountPct ?? 0;
  const q = quotePremium(product, sum, excessIdx, discount);
  const step = product.maxSum > 1_000_000 ? 50_000 : product.maxSum > 100_000 ? 5_000 : 500;

  const heading = useMemo(() => {
    if (asset) return { title: assetTitle(asset), lines: [asset.kind === 'vehicle' ? asset.registration : null, asset.address].filter(Boolean) as string[] };
    const t = product.assetKind === 'vehicle' ? [name || 'Your vehicle', year].filter(Boolean).join(' ') : product.assetKind === 'property' ? 'Your home' : name || product.name;
    return { title: t, lines: [product.assetKind === 'vehicle' ? reg : null, address].filter(Boolean) as string[] };
  }, [asset, product, name, year, reg, address]);

  const activate = async () => {
    setErr('');
    let item = '';
    let newAsset: BuyInput['newAsset'] = null;
    if (asset) {
      item = [assetTitle(asset), asset.kind === 'vehicle' ? asset.registration : asset.address].filter(Boolean).join(' · ');
    } else if (product.assetKind === 'vehicle') {
      if (!name.trim()) return setErr('Enter the make and model.');
      if (!reg.trim()) return setErr('Enter the registration number.');
      const y = Number(year) || null;
      if (y && (y < 1980 || y > new Date().getFullYear() + 1)) return setErr('Enter a valid year.');
      item = [`${name.trim()}${y ? ` ${y}` : ''}`, reg.trim().toUpperCase()].join(' · ');
      newAsset = { kind: 'vehicle', name: name.trim(), year: y, registration: reg.trim().toUpperCase(), address: address.trim() || null, odometer_km: null };
    } else if (product.assetKind === 'property') {
      if (!address.trim()) return setErr('Enter the property address.');
      item = address.trim();
      newAsset = { kind: 'property', name: 'Home', address: address.trim(), year: null, registration: null, odometer_km: null };
    } else {
      if (!name.trim()) return setErr('Describe the device.');
      item = name.trim();
    }
    if (!agree) return setErr('Please confirm the declaration.');
    setBusy(true);
    const e = await onBuy({ item_description: item, sum_insured: sum, excess: q.excess, monthly_premium: q.monthly, asset_id: asset?.id ?? null, newAsset });
    setBusy(false);
    if (e) setErr(e);
  };

  return (
    <FullPage title={TITLES[product.id] ?? product.name} onBack={onClose} right={<Info size={22} color="white" />}>
      <div style={{ margin: '-20px -20px 0' }}>
        <Scene kind={product.scene} height={200} />
      </div>

      {/* Asset + instant quote */}
      <div className="p-card" style={{ padding: 16, marginTop: -34, position: 'relative', display: 'flex', gap: 12, alignItems: 'center' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ ...head, fontWeight: 800, fontSize: 21, color: 'var(--ink)' }}>{heading.title}</div>
          {heading.lines.map((l) => <div key={l} style={{ fontSize: 16, color: 'var(--text-secondary)', marginTop: 2 }}>{l}</div>)}
        </div>
        <div style={{ border: '1px solid #F1DDAE', background: 'var(--gold-light)', borderRadius: 14, padding: '8px 14px', textAlign: 'center', flexShrink: 0 }}>
          <div style={{ ...head, fontWeight: 700, fontSize: 14, color: 'var(--gold-dark)', lineHeight: 1.1 }}>Instant<br />Quote</div>
          <div style={{ ...head, fontWeight: 900, fontSize: 26, color: 'var(--ink)' }}>{formatRand(q.full)}<span style={{ fontSize: 15 }}>/m</span></div>
        </div>
      </div>

      {/* Choose / describe what is insured */}
      {kindAssets.length > 0 && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {kindAssets.map((a) => (
            <button key={a.id} className={`chip ${assetId === a.id ? 'active' : 'inactive'}`} onClick={() => setAssetId(a.id)}>{assetTitle(a)}</button>
          ))}
          <button className={`chip ${assetId === null ? 'active' : 'inactive'}`} onClick={() => setAssetId(null)}>+ New {product.assetKind === 'vehicle' ? 'vehicle' : 'property'}</button>
        </div>
      )}
      {!asset && (
        <div className="p-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {product.assetKind === 'vehicle' && (
            <>
              <input className="input" placeholder="Make & model, e.g. Toyota Fortuner" value={name} onChange={(e) => setName(e.target.value)} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <input className="input" placeholder="Year" inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value)} />
                <input className="input" placeholder="Registration" value={reg} onChange={(e) => setReg(e.target.value)} />
              </div>
              <input className="input" placeholder="Where it's parked at night (address)" value={address} onChange={(e) => setAddress(e.target.value)} />
            </>
          )}
          {product.assetKind === 'property' && (
            <input className="input" placeholder="Property address, e.g. 45 Bellview Way, Randburg" value={address} onChange={(e) => setAddress(e.target.value)} />
          )}
          {!product.assetKind && (
            <input className="input" placeholder={product.itemPlaceholder} value={name} onChange={(e) => setName(e.target.value)} />
          )}
        </div>
      )}

      {/* What's covered */}
      <div className="p-card" style={{ padding: '6px 16px' }}>
        {product.covers.map((c) => <CheckItem key={c}>{c}</CheckItem>)}
        <CheckItem muted>Repairs via certified FIXA pros</CheckItem>
      </div>

      {/* Price with discount */}
      <div className="p-card" style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
        <Sparkles size={22} color="var(--gold-dark)" />
        <div style={{ flex: 1, fontSize: 15, color: 'var(--ink)' }}>
          Pay <b style={{ ...head, fontWeight: 900, fontSize: 22 }}>{formatRand(q.monthly)}</b>/month
          {discount > 0 ? <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}> with your {discount}% FIXA Risk Score discount</span>
            : <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}> · excess {formatRand(q.excess)}</span>}
        </div>
        <button onClick={() => setAdjust((v) => !v)} style={{ background: 'none', border: 'none', color: 'var(--teal)', ...head, fontWeight: 800, fontSize: 13, cursor: 'pointer' }}>{adjust ? 'Done' : 'Adjust'}</button>
      </div>
      {adjust && (
        <div className="p-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="form-group">
            <label className="form-label" style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Amount to insure</span><span style={{ color: 'var(--teal)' }}>{formatRand(sum)}</span>
            </label>
            <input type="range" min={product.minSum} max={product.maxSum} step={step} value={sum}
              onChange={(e) => setSum(Number(e.target.value))} style={{ width: '100%', accentColor: 'var(--teal)' }} />
          </div>
          <div className="form-group">
            <label className="form-label">Excess per claim: {formatRand(q.excess)}</label>
            <div className="tab-row">
              {EXCESS_OPTIONS.map((o, i) => (
                <button key={o.label} className={`tab-btn ${excessIdx === i ? 'active' : ''}`} onClick={() => setExcessIdx(i)}>{o.label}</button>
              ))}
            </div>
          </div>
        </div>
      )}

      <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 13, color: 'var(--text-secondary)', cursor: 'pointer' }}>
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} style={{ marginTop: 2, accentColor: 'var(--teal)' }} />
        I confirm the information is true and the insured items are in good condition. I accept the policy wording and debit order terms.
      </label>
      <ErrorText msg={err} />

      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <button className="btn btn-ink btn-pill btn-full btn-lg" style={{ color: 'white', flex: 1, fontSize: 19 }} onClick={activate} disabled={busy}>
          {busy ? 'Activating…' : 'Activate Coverage'}
        </button>
        <Technician size={60} style={{ flexShrink: 0 }} />
      </div>

      <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.8, borderTop: '1px solid var(--border)', paddingTop: 10 }}>
        • Comprehensive cover from day one<br />
        • Lower premiums when you service through the FIXA network<br />
        • Easy claims with repairs coordinated by FIXA
      </div>
      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Quotes are indicative and subject to underwriting and the full policy wording.</div>
    </FullPage>
  );
};
