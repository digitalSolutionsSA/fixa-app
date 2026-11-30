import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Info, Sparkles, Truck } from 'lucide-react';
import { DEFAULT_EXCESS_IDX, INSURER_NAME, ROADSIDE_COVERS, ROADSIDE_MONTHLY, formatRand, quotePremium, type InsuranceProduct } from '../../../lib/insurance';
import {
  assetTitle, isValidVin, normaliseVin, uploadAssetPhoto, deleteAssetPhotos, vehicleTypeInfo,
  MIN_VEHICLE_PHOTOS, MAX_VEHICLE_PHOTOS, type InsuredAsset, type RiskScore, type VehicleType,
} from '../../../lib/assets';
import { Scene, Technician } from '../../../components/Scenes';
import { FullPage, CheckItem, ErrorText, PhotoPicker, VehicleTypePicker, head } from './ui';

export type BuyInput = {
  item_description: string;
  sum_insured: number;
  excess: number;
  monthly_premium: number;
  asset_id: string | null;
  roadside_assistance: boolean;
  newAsset: Omit<InsuredAsset, 'id' | 'created_at' | 'consumer_id'> | null;
  /** Details filled in now for an existing vehicle that was missing them (VIN, type, photos). */
  assetPatch: Partial<InsuredAsset> | null;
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
  isDemo: boolean;
  consumerId?: string;
  onClose: () => void;
  onBuy: (input: BuyInput) => Promise<string | null>;
}> = ({ product, assets, scores, initialAssetId, isDemo, consumerId, onClose, onBuy }) => {
  const kindAssets = product.assetKind ? assets.filter((a) => a.kind === product.assetKind) : [];
  const [assetId, setAssetId] = useState<string | null>(initialAssetId ?? kindAssets[0]?.id ?? null);
  const asset = kindAssets.find((a) => a.id === assetId) ?? null;

  // New asset / item details
  const [name, setName] = useState('');
  const [year, setYear] = useState('');
  const [reg, setReg] = useState('');
  const [address, setAddress] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType>('car');
  const [vin, setVin] = useState('');
  const [photos, setPhotos] = useState<{ path: string; preview: string }[]>([]);
  const [uploading, setUploading] = useState(false);
  const done = useRef(false);
  const photosRef = useRef(photos);
  photosRef.current = photos;
  // Remove uploaded photos if the customer backs out without activating.
  useEffect(() => () => {
    if (!done.current && !isDemo) deleteAssetPhotos(photosRef.current.map((p) => p.path).filter((p) => !p.startsWith('demo/')));
  }, [isDemo]);

  const isVehicle = product.assetKind === 'vehicle';
  // An existing vehicle saved before VIN / photos were required still needs them.
  const needsVin = isVehicle && (!asset || !asset.vin);
  const existingPhotos = asset?.photos?.length ?? 0;
  const needsPhotos = isVehicle && (!asset || existingPhotos < MIN_VEHICLE_PHOTOS);
  const needsType = isVehicle && (!asset || !asset.vehicle_type);

  const [sum, setSum] = useState(product.defaultSum);
  const [excessIdx, setExcessIdx] = useState(DEFAULT_EXCESS_IDX);
  const [roadside, setRoadside] = useState(false);
  const [adjust, setAdjust] = useState(false);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const risk = asset ? scores[asset.id] : undefined;
  const discount = risk?.discountPct ?? 0;
  const q = quotePremium(product, sum, excessIdx, discount, roadside);
  const base = quotePremium(product, sum, DEFAULT_EXCESS_IDX, discount, false).monthly;

  const addPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    setErr(''); setUploading(true);
    try {
      for (const f of Array.from(files).slice(0, MAX_VEHICLE_PHOTOS - existingPhotos - photos.length)) {
        const preview = URL.createObjectURL(f);
        const path = isDemo || !consumerId ? `demo/${crypto.randomUUID()}.jpg` : await uploadAssetPhoto(consumerId, f);
        setPhotos((p) => [...p, { path, preview }]);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Upload failed.');
    }
    setUploading(false);
  };
  const removePhoto = (path: string) => {
    setPhotos((p) => p.filter((x) => x.path !== path));
    if (!path.startsWith('demo/')) deleteAssetPhotos([path]);
  };
  const step = product.maxSum > 1_000_000 ? 50_000 : product.maxSum > 100_000 ? 5_000 : 500;

  const heading = useMemo(() => {
    if (asset) return { title: assetTitle(asset), lines: [asset.kind === 'vehicle' ? asset.registration : null, asset.address].filter(Boolean) as string[] };
    const t = product.assetKind === 'vehicle' ? [name || `Your ${vehicleTypeInfo(vehicleType).label.toLowerCase()}`, year].filter(Boolean).join(' ') : product.assetKind === 'property' ? 'Your home' : name || product.name;
    return { title: t, lines: [product.assetKind === 'vehicle' ? reg : null, address].filter(Boolean) as string[] };
  }, [asset, product, name, year, reg, address, vehicleType]);

  const activate = async () => {
    setErr('');
    let item = '';
    let newAsset: BuyInput['newAsset'] = null;
    let assetPatch: BuyInput['assetPatch'] = null;
    const photoPaths = photos.map((p) => p.path).filter((p) => !p.startsWith('demo/'));
    if (isVehicle) {
      if (needsVin && !vin.trim()) return setErr('Enter the VIN number (on the licence disc or registration papers).');
      if (needsVin && !isValidVin(vin)) return setErr('That VIN doesn\'t look right. It is 11 to 17 letters and numbers.');
      if (needsPhotos && existingPhotos + photos.length < MIN_VEHICLE_PHOTOS) return setErr(`Upload at least ${MIN_VEHICLE_PHOTOS} photos of the vehicle (front, back and both sides).`);
    }
    if (asset) {
      item = [assetTitle(asset), asset.kind === 'vehicle' ? asset.registration : asset.address].filter(Boolean).join(' · ');
      if (isVehicle && (needsVin || needsType || photos.length)) {
        assetPatch = {
          ...(needsVin ? { vin: normaliseVin(vin) } : {}),
          ...(needsType ? { vehicle_type: vehicleType } : {}),
          ...(photos.length ? { photos: [...(asset.photos ?? []), ...photoPaths] } : {}),
        };
      }
    } else if (isVehicle) {
      if (!name.trim()) return setErr('Enter the make and model.');
      if (!reg.trim()) return setErr('Enter the registration number.');
      const y = Number(year) || null;
      if (y && (y < 1950 || y > new Date().getFullYear() + 1)) return setErr('Enter a valid year.');
      item = [`${name.trim()}${y ? ` ${y}` : ''}`, reg.trim().toUpperCase()].join(' · ');
      newAsset = {
        kind: 'vehicle', name: name.trim(), year: y, registration: reg.trim().toUpperCase(), address: address.trim() || null, odometer_km: null,
        vehicle_type: vehicleType, vin: normaliseVin(vin), photos: photoPaths,
      };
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
    const e = await onBuy({
      item_description: item, sum_insured: sum, excess: q.excess, monthly_premium: q.monthly, asset_id: asset?.id ?? null,
      roadside_assistance: isVehicle && roadside, newAsset, assetPatch,
    });
    setBusy(false);
    if (e) setErr(e); else done.current = true;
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
        <div style={{ border: '1px solid var(--yellow)', background: 'var(--gold-light)', borderRadius: 14, padding: '8px 14px', textAlign: 'center', flexShrink: 0 }}>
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
              <VehicleTypePicker value={vehicleType} onChange={setVehicleType} />
              <input className="input" placeholder={vehicleType === 'motorcycle' ? 'Make & model, e.g. BMW R 1250 GS' : vehicleType === 'caravan' ? 'Make & model, e.g. Jurgens Exclusive' : vehicleType === 'bakkie' ? 'Make & model, e.g. Toyota Hilux' : 'Make & model, e.g. VW Polo'} value={name} onChange={(e) => setName(e.target.value)} />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <input className="input" placeholder="Year" inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value)} />
                <input className="input" placeholder="Registration" value={reg} onChange={(e) => setReg(e.target.value)} />
              </div>
              <input className="input" placeholder="VIN number (17 characters)" autoCapitalize="characters" maxLength={20} value={vin} onChange={(e) => setVin(e.target.value.toUpperCase())} style={{ fontFamily: 'monospace', letterSpacing: 1 }} />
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

      {asset && isVehicle && (needsVin || needsType) && (
        <div className="p-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ ...head, fontWeight: 800, fontSize: 16, color: 'var(--ink)' }}>A few more details</div>
          {needsType && <VehicleTypePicker value={vehicleType} onChange={setVehicleType} />}
          {needsVin && <input className="input" placeholder="VIN number (17 characters)" autoCapitalize="characters" maxLength={20} value={vin} onChange={(e) => setVin(e.target.value.toUpperCase())} style={{ fontFamily: 'monospace', letterSpacing: 1 }} />}
        </div>
      )}

      {needsPhotos && (
        <div className="p-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div>
            <div style={{ ...head, fontWeight: 800, fontSize: 18, color: 'var(--ink)' }}>Photos of the {vehicleTypeInfo(asset?.vehicle_type ?? vehicleType).label.toLowerCase()}</div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>
              At least {MIN_VEHICLE_PHOTOS}: front, back, left and right side. Add the odometer and any existing damage too.
            </div>
          </div>
          <PhotoPicker photos={photos} max={MAX_VEHICLE_PHOTOS - existingPhotos} uploading={uploading} onAdd={addPhotos} onRemove={removePhoto} />
          <div style={{ fontSize: 12.5, fontWeight: 700, color: existingPhotos + photos.length >= MIN_VEHICLE_PHOTOS ? 'var(--green)' : 'var(--text-muted)' }}>
            {existingPhotos + photos.length} of {MIN_VEHICLE_PHOTOS} required photos
          </div>
        </div>
      )}

      {/* What's covered */}
      <div className="p-card" style={{ padding: '6px 16px' }}>
        {product.covers.map((c) => <CheckItem key={c}>{c}</CheckItem>)}
        <CheckItem muted>Repairs via certified FIXA pros</CheckItem>
      </div>

      {/* Choose your excess: only changes the premium */}
      <div className="p-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div>
          <div style={{ ...head, fontWeight: 800, fontSize: 18, color: 'var(--ink)' }}>Choose your excess</div>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>What you pay towards each claim. A higher excess means a lower monthly premium.</div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${product.excessOptions.length}, 1fr)`, gap: 6 }}>
          {product.excessOptions.map((amt, i) => {
            const sel = excessIdx === i;
            const m = quotePremium(product, sum, i, discount, false).monthly;
            const diff = m - base;
            return (
              <button key={amt} onClick={() => setExcessIdx(i)}
                style={{ padding: '10px 2px', borderRadius: 12, border: `2px solid ${sel ? 'var(--teal)' : 'var(--border)'}`, background: sel ? 'var(--teal-light)' : 'white', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                <span style={{ ...head, fontWeight: 900, fontSize: 14, color: sel ? 'var(--teal)' : 'var(--ink)', whiteSpace: 'nowrap' }}>{formatRand(amt)}</span>
                <span style={{ fontSize: 11, color: diff < 0 ? 'var(--green)' : diff > 0 ? 'var(--red-dark)' : 'var(--text-muted)', fontWeight: 700 }}>
                  {diff === 0 ? 'standard' : `${diff > 0 ? '+' : '−'}${formatRand(Math.abs(diff))}/m`}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Roadside assistance add-on (vehicles) */}
      {isVehicle && (
        <button onClick={() => setRoadside((v) => !v)} className="p-card"
          style={{ padding: 16, display: 'flex', gap: 12, alignItems: 'flex-start', width: '100%', textAlign: 'left', cursor: 'pointer', border: `2px solid ${roadside ? 'var(--teal)' : 'var(--border)'}`, background: roadside ? 'var(--teal-light)' : 'white' }}>
          <div style={{ width: 42, height: 42, borderRadius: 10, background: 'var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Truck size={22} color="white" /></div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ ...head, fontWeight: 800, fontSize: 17, color: 'var(--ink)', flex: 1 }}>Add roadside assistance</span>
              <span style={{ ...head, fontWeight: 900, fontSize: 15, color: 'var(--ink)' }}>+{formatRand(ROADSIDE_MONTHLY)}/m</span>
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>Through {INSURER_NAME}'s towing and roadside partners.</div>
            <div style={{ fontSize: 13, color: 'var(--ink)', marginTop: 6, lineHeight: 1.6 }}>{ROADSIDE_COVERS.map((c) => <div key={c}>• {c}</div>)}</div>
          </div>
          <div style={{ width: 26, height: 26, borderRadius: 7, border: `2px solid ${roadside ? 'var(--teal)' : 'var(--border)'}`, background: roadside ? 'var(--teal)' : 'white', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontWeight: 900 }}>
            {roadside ? '✓' : ''}
          </div>
        </button>
      )}

      {/* Price with discount */}
      <div className="p-card" style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
        <Sparkles size={22} color="var(--gold-dark)" />
        <div style={{ flex: 1, fontSize: 15, color: 'var(--ink)' }}>
          Pay <b style={{ ...head, fontWeight: 900, fontSize: 22 }}>{formatRand(q.monthly)}</b>/month
          {discount > 0 ? <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}> with your {discount}% FIXA Risk Score discount</span>
            : null}
          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>Excess {formatRand(q.excess)}{q.roadside ? ` · incl. roadside assistance` : ''}</div>
        </div>
        <button onClick={() => setAdjust((v) => !v)} style={{ background: 'none', border: 'none', color: 'var(--teal)', ...head, fontWeight: 800, fontSize: 13, cursor: 'pointer' }}>{adjust ? 'Done' : 'Cover amount'}</button>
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
        </div>
      )}

      <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', fontSize: 13, color: 'var(--text-secondary)', cursor: 'pointer' }}>
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} style={{ marginTop: 2, accentColor: 'var(--teal)' }} />
        I confirm the information is true and the insured items are in good condition. I accept the policy wording and debit order terms.
      </label>
      <ErrorText msg={err} />

      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <button className="btn btn-ink btn-pill btn-full btn-lg" style={{ color: 'white', flex: 1, fontSize: 19 }} onClick={activate} disabled={busy || uploading}>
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
