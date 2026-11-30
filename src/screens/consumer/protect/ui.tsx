import React, { useRef } from 'react';
import { ChevronLeft, CheckCircle2, ShieldCheck, Phone, ChevronRight, X, Camera, Loader2 } from 'lucide-react';
import { VEHICLE_TYPES, type VehicleType } from '../../../lib/assets';
import { INSURER_NAME, ASSISTANCE_LINE, formatRand, quotePremium, type InsuranceProduct, type Policy } from '../../../lib/insurance';
import { Scene } from '../../../components/Scenes';

export const head: React.CSSProperties = { fontFamily: 'var(--font-head)' };

export const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' });

/** Full-screen page that slides over the Protect tab, with the gradient header. */
export const FullPage: React.FC<{
  title: string;
  onBack: () => void;
  right?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, onBack, right, footer, children }) => (
  <div className="full-page">
    <div style={{ background: 'var(--brand-grad)', paddingTop: 'env(safe-area-inset-top)', flexShrink: 0, boxShadow: '0 2px 10px rgba(0,0,0,0.18)' }}>
      <div style={{ height: 60, display: 'grid', gridTemplateColumns: '44px 1fr 44px', alignItems: 'center', padding: '0 12px', maxWidth: 760, margin: '0 auto' }}>
        <button onClick={onBack} aria-label="Back" style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4, display: 'flex' }}>
          <ChevronLeft size={28} color="white" />
        </button>
        <div style={{ ...head, fontWeight: 800, fontSize: 20, color: 'white', textAlign: 'center', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</div>
        <div style={{ justifySelf: 'end' }}>{right}</div>
      </div>
    </div>
    <div className="screen">
      <div className="screen-content" style={{ paddingBottom: 'calc(28px + env(safe-area-inset-bottom))' }}>{children}</div>
    </div>
    {footer}
  </div>
);

export const Sheet: React.FC<{ title: string; onClose: () => void; children: React.ReactNode }> = ({ title, onClose, children }) => (
  <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }} onClick={onClose}>
    <div className="fade-in" onClick={(e) => e.stopPropagation()}
      style={{ background: 'white', borderRadius: '20px 20px 0 0', width: '100%', maxWidth: 560, maxHeight: '92vh', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '18px 20px 12px', borderBottom: '1px solid var(--border)' }}>
        <div style={{ ...head, fontWeight: 900, fontSize: 18, color: 'var(--ink)' }}>{title}</div>
        <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4 }}><X size={20} color="var(--text-muted)" /></button>
      </div>
      <div className="sheet-body" style={{ overflowY: 'auto', padding: '16px 20px calc(28px + env(safe-area-inset-bottom))', display: 'flex', flexDirection: 'column', gap: 14 }}>
        <style>{`.sheet-body > * { flex-shrink: 0; }`}</style>
        {children}
      </div>
    </div>
  </div>
);

export const CheckItem: React.FC<{ children: React.ReactNode; muted?: boolean }> = ({ children, muted }) => (
  <div className="p-check">
    <CheckCircle2 size={22} color="white" fill={muted ? 'var(--gold)' : 'var(--teal)'} style={{ flexShrink: 0 }} />
    <span style={{ flex: 1 }}>{children}</span>
  </div>
);

/** Photo grid with an "Add photo" tile. Previews are local object URLs. */
export const PhotoPicker: React.FC<{
  photos: { path: string; preview: string }[];
  max: number;
  uploading: boolean;
  onAdd: (files: FileList | null) => void;
  onRemove?: (path: string) => void;
  label?: string;
}> = ({ photos, max, uploading, onAdd, onRemove, label = 'Add photo' }) => {
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
        {photos.map((p) => (
          <div key={p.path} style={{ position: 'relative' }}>
            <img src={p.preview} alt="" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover', borderRadius: 10, display: 'block' }} />
            {onRemove && (
              <button onClick={() => onRemove(p.path)} aria-label="Remove photo"
                style={{ position: 'absolute', top: 4, right: 4, width: 24, height: 24, borderRadius: '50%', border: 'none', background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                <X size={14} color="white" />
              </button>
            )}
          </div>
        ))}
        {photos.length < max && (
          <button onClick={() => fileRef.current?.click()} disabled={uploading}
            style={{ aspectRatio: '1', borderRadius: 10, border: '2px dashed var(--border)', background: 'var(--bg)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, cursor: 'pointer', color: 'var(--text-muted)', fontSize: 12 }}>
            {uploading ? <Loader2 size={22} color="var(--teal)" style={{ animation: 'spin 0.8s linear infinite' }} /> : <><Camera size={24} />{label}</>}
          </button>
        )}
      </div>
      <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { onAdd(e.target.files); e.target.value = ''; }} />
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </>
  );
};

/** Car / bakkie / motorcycle / caravan picker. */
export const VehicleTypePicker: React.FC<{ value: VehicleType; onChange: (v: VehicleType) => void }> = ({ value, onChange }) => (
  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
    {VEHICLE_TYPES.map((t) => {
      const sel = value === t.id;
      return (
        <button key={t.id} type="button" onClick={() => onChange(t.id)}
          style={{ padding: '10px 4px', borderRadius: 12, border: `2px solid ${sel ? 'var(--teal)' : 'var(--border)'}`, background: sel ? 'var(--teal-light)' : 'white', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
          <span style={{ fontSize: 24 }}>{t.emoji}</span>
          <span style={{ ...head, fontWeight: 800, fontSize: 12.5, color: sel ? 'var(--teal)' : 'var(--ink)' }}>{t.label}</span>
        </button>
      );
    })}
  </div>
);

export const ErrorText: React.FC<{ msg: string }> = ({ msg }) =>
  msg ? <div style={{ color: 'var(--red-dark)', fontSize: 13 }}>{msg}</div> : null;

/** Small insurer wordmark (shield + name) used on product cards. */
export const InsurerMark: React.FC<{ light?: boolean }> = ({ light }) => (
  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, ...head, fontWeight: 900, fontSize: 11, letterSpacing: 0.6, color: light ? 'white' : 'var(--ink)' }}>
    <ShieldCheck size={15} color={light ? 'var(--gold)' : 'var(--teal)'} /> PUBLICON
  </span>
);

/** "Insured by PUBLICON Insurance" banner, with the 24h line when configured. */
export const InsurerBanner: React.FC<{ onEmergency?: () => void }> = ({ onEmergency }) => (
  <div style={{ background: 'linear-gradient(120deg, var(--teal-deep), #156E73 55%, #1B8A8F)', borderRadius: 18, padding: '16px 18px', color: 'white', display: 'flex', alignItems: 'center', gap: 14 }}>
    <div style={{ width: 46, height: 52, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <svg viewBox="0 0 40 46" width="40" height="46"><path d="M20 2 L37 8 V22 Q37 36 20 44 Q3 36 3 22 V8Z" fill="none" stroke="#F5B800" strokeWidth="3.5" /><circle cx="20" cy="22" r="5" fill="#F5B800" /></svg>
    </div>
    <div style={{ flex: 1 }}>
      <div style={{ fontSize: 10, letterSpacing: 1.5, opacity: 0.75 }}>INSURED BY</div>
      <div style={{ ...head, fontWeight: 900, fontSize: 20, letterSpacing: 1 }}>{INSURER_NAME.split(' ')[0]}</div>
      <div style={{ fontSize: 11, letterSpacing: 4, color: 'var(--gold)' }}>INSURANCE</div>
    </div>
    {ASSISTANCE_LINE ? (
      <a href={`tel:${ASSISTANCE_LINE.replace(/\s/g, '')}`} style={{ color: 'white', textAlign: 'right', textDecoration: 'none' }}>
        <div style={{ fontSize: 11, opacity: 0.75 }}>24h assistance</div>
        <div style={{ ...head, fontWeight: 900, fontSize: 16 }}>{ASSISTANCE_LINE}</div>
      </a>
    ) : onEmergency ? (
      <button onClick={onEmergency} className="btn btn-sm" style={{ background: 'rgba(255,255,255,0.15)', color: 'white' }}>24h help</button>
    ) : null}
  </div>
);

/** Shield badge with the FIXA Risk Score (on policy photos). */
export const ScoreShield: React.FC<{ score: number; size?: number }> = ({ score, size = 54 }) => (
  <div style={{ position: 'relative', width: size, height: size * 1.12 }}>
    <svg viewBox="0 0 40 45" width={size} height={size * 1.12} style={{ position: 'absolute', inset: 0 }}>
      <path d="M20 1 L38 7 V21 Q38 36 20 44 Q2 36 2 21 V7Z" fill="var(--green)" stroke="white" strokeWidth="2.5" />
    </svg>
    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', ...head, fontWeight: 900, fontSize: size * 0.4, color: 'white', paddingBottom: size * 0.08 }}>{score}</div>
  </div>
);

/** Semicircle gauge (0–100) as on the vehicle profile. */
export const ScoreGauge: React.FC<{ score: number; label: string; color: string; size?: number }> = ({ score, label, color, size = 130 }) => {
  const r = 50;
  const c = Math.PI * r;
  return (
    <div style={{ position: 'relative', width: size, height: size * 0.72, background: 'white', borderRadius: '50% 50% 18px 18px / 60% 60% 18px 18px', boxShadow: '0 2px 10px rgba(22,50,79,0.12)' }}>
      <svg viewBox="0 0 120 70" width={size} height={size * 0.6} style={{ position: 'absolute', top: 6, left: 0 }}>
        <defs>
          <linearGradient id="gauge-g" x1="0" x2="1">
            <stop offset="0" stopColor="var(--green)" /><stop offset="0.6" stopColor="var(--green)" /><stop offset="1" stopColor="#F5B800" />
          </linearGradient>
        </defs>
        <path d="M10 62 A50 50 0 0 1 110 62" fill="none" stroke="#E4E9F0" strokeWidth="9" strokeLinecap="round" />
        <path d="M10 62 A50 50 0 0 1 110 62" fill="none" stroke="url(#gauge-g)" strokeWidth="9" strokeLinecap="round"
          strokeDasharray={`${(score / 100) * c} ${c}`} />
      </svg>
      <div style={{ position: 'absolute', left: 0, right: 0, top: size * 0.2, textAlign: 'center' }}>
        <div style={{ ...head, fontWeight: 900, fontSize: size * 0.3, color: 'var(--ink)', lineHeight: 1 }}>{score}</div>
        <div style={{ ...head, fontWeight: 800, fontSize: size * 0.12, color }}>{label}</div>
      </div>
    </div>
  );
};

/** Horizontal risk bar 0–100 (property profile). */
export const ScoreBar: React.FC<{ score: number; label: string; color: string }> = ({ score, label, color }) => (
  <div className="p-card" style={{ padding: 16 }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
      <div style={{ width: 52, height: 52, borderRadius: '50%', background: color, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: `0 0 0 4px ${color}33` }}>
        <CheckCircle2 size={30} color="white" />
      </div>
      <div style={{ flex: 1 }}>
        <div style={{ ...head, fontWeight: 800, fontSize: 19, color: 'var(--ink)' }}>FIXA Risk Score</div>
        <div style={{ ...head, fontWeight: 700, fontSize: 16, color }}>{label}</div>
      </div>
      <div style={{ textAlign: 'right' }}>
        <span style={{ ...head, fontWeight: 900, fontSize: 38, color: 'var(--ink)' }}>{score}</span>
        <div style={{ fontSize: 14, color: 'var(--text-secondary)', marginTop: -6 }}>/ 100</div>
      </div>
    </div>
    <div style={{ position: 'relative', height: 12, borderRadius: 6, marginTop: 14, background: 'linear-gradient(90deg, var(--red-panic), #F5B800 45%, var(--green) 65%, var(--green))' }}>
      <div style={{ position: 'absolute', top: -4, left: `calc(${score}% - 3px)`, width: 6, height: 20, borderRadius: 3, background: 'var(--ink)', border: '2px solid white' }} />
    </div>
    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-muted)', marginTop: 6 }}>
      <span>0</span><span>50</span><span>100</span>
    </div>
  </div>
);

/** Large photo card for an insurance product ("Home Insurance · From R…/month"). */
export const ProductCard: React.FC<{ product: InsuranceProduct; onClick: () => void; compact?: boolean }> = ({ product, onClick, compact }) => {
  const from = quotePremium(product, product.minSum).monthly;
  return (
    <button onClick={onClick} className="p-card animate-in" style={{ padding: 0, textAlign: 'left', cursor: 'pointer', width: '100%' }}>
      <Scene kind={product.scene} height={compact ? 96 : 128}>
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg, rgba(0,0,0,0.05) 20%, rgba(15,78,82,0.88) 100%)' }} />
        <div style={{ position: 'absolute', right: 16, top: 0, bottom: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'flex-end', textAlign: 'right', color: 'white', maxWidth: '58%', textShadow: '0 1px 4px rgba(0,0,0,0.35)' }}>
          <div style={{ ...head, fontWeight: 800, fontSize: compact ? 19 : 25, lineHeight: 1.1 }}>{product.name}{product.id === 'vehicle' || product.id === 'home_contents' ? <><br />Insurance</> : null}</div>
          {!compact && <div style={{ fontSize: 13, opacity: 0.9, marginTop: 8, lineHeight: 1.3 }}>{product.tagline}</div>}
        </div>
      </Scene>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '11px 16px', background: 'var(--gold-light)' }}>
        <span style={{ fontSize: 16, color: 'var(--ink)' }}>From <b style={{ ...head, fontWeight: 900 }}>{formatRand(from)}</b>/month</span>
        <InsurerMark />
      </div>
    </button>
  );
};

/** "My Policies" card: photo with Active + score shield, premium and Submit a Claim. */
export const PolicyCard: React.FC<{
  policy: Policy;
  product: InsuranceProduct;
  title: string;
  subtitle: string;
  score?: number | null;
  onOpen: () => void;
  onClaim: () => void;
}> = ({ policy, product, title, subtitle, score, onOpen, onClaim }) => {
  const active = policy.status === 'active';
  const renew = new Date(new Date(policy.start_date).getTime() + 365 * 86400000);
  return (
    <div className="p-card animate-in" style={{ opacity: active ? 1 : 0.65 }}>
      <button onClick={onOpen} style={{ display: 'block', width: '100%', textAlign: 'left', background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}>
        <div style={{ padding: '14px 16px 10px', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          <div style={{ width: 36, height: 36, borderRadius: 10, background: 'var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, flexShrink: 0 }}>{product.emoji}</div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ ...head, fontWeight: 800, fontSize: 18, color: 'var(--ink)' }}>{title}</div>
            <div style={{ fontSize: 14, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{subtitle}</div>
          </div>
          <ChevronRight size={18} color="var(--text-muted)" style={{ marginTop: 8 }} />
        </div>
        <Scene kind={product.scene} height={104} style={{ margin: '0 12px', borderRadius: 12 }}>
          <div style={{ position: 'absolute', right: 12, top: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ ...head, fontWeight: 800, fontSize: 22, color: 'white', textShadow: '0 1px 6px rgba(0,0,0,0.5)' }}>{active ? 'Active' : policy.status === 'cancelled' ? 'Cancelled' : 'Lapsed'}</span>
          </div>
          {score != null && <div style={{ position: 'absolute', right: 14, bottom: 6 }}><ScoreShield score={score} size={44} /></div>}
        </Scene>
        <div style={{ display: 'flex', alignItems: 'center', padding: '12px 16px 4px', gap: 10 }}>
          <div style={{ flex: 1 }}>
            <div style={{ ...head, fontWeight: 700, fontSize: 15, color: 'var(--ink)' }}>{product.name} Policy</div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 5, marginTop: 2 }}>
              <CheckCircle2 size={15} color="white" fill="var(--teal)" /> Renews {fmtDate(renew.toISOString())}
            </div>
          </div>
          <div style={{ ...head, fontWeight: 900, fontSize: 20, color: 'var(--ink)' }}>{formatRand(policy.monthly_premium)}<span style={{ fontSize: 13, fontWeight: 700 }}>/m</span></div>
        </div>
      </button>
      {active && (
        <div style={{ padding: '10px 16px 16px', display: 'flex', justifyContent: 'center' }}>
          <button className="btn btn-gold btn-pill" style={{ minWidth: 220, fontSize: 16 }} onClick={onClaim}>Submit a Claim</button>
        </div>
      )}
    </div>
  );
};

export const EmergencyCard: React.FC<{ onTow: () => void; onHome: () => void }> = ({ onTow, onHome }) => (
  <div className="p-card">
    <div className="p-row" style={{ paddingTop: 14 }}>
      <span style={{ fontSize: 24 }}>🚨</span>
      <div style={{ ...head, fontWeight: 800, fontSize: 18, color: 'var(--ink)', flex: 1 }}>24h Emergency Assistance</div>
    </div>
    <button className="p-row" onClick={onTow} style={{ width: '100%', background: 'none', border: 'none', borderTop: '1px solid var(--border)', cursor: 'pointer', textAlign: 'left' }}>
      <span style={{ fontSize: 22 }}>🚛</span>
      <div style={{ flex: 1 }}>
        <div style={{ ...head, fontWeight: 700, fontSize: 15, color: 'var(--ink)' }}>Tow truck or roadside help</div>
        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Get a FIXA mechanic to you</div>
      </div>
      <ChevronRight size={18} color="var(--text-muted)" />
    </button>
    <button className="p-row" onClick={onHome} style={{ width: '100%', background: 'none', border: 'none', borderTop: '1px solid var(--border)', cursor: 'pointer', textAlign: 'left' }}>
      <span style={{ fontSize: 22 }}>🏠</span>
      <div style={{ flex: 1 }}>
        <div style={{ ...head, fontWeight: 700, fontSize: 15, color: 'var(--ink)' }}>Home emergency</div>
        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Burst pipe, electrical fault, break-in</div>
      </div>
      <ChevronRight size={18} color="var(--text-muted)" />
    </button>
    {ASSISTANCE_LINE && (
      <a className="p-row" href={`tel:${ASSISTANCE_LINE.replace(/\s/g, '')}`} style={{ textDecoration: 'none', borderTop: '1px solid var(--border)' }}>
        <Phone size={20} color="var(--teal)" />
        <span style={{ ...head, fontWeight: 800, fontSize: 17, color: 'var(--ink)' }}>{ASSISTANCE_LINE}</span>
      </a>
    )}
  </div>
);
