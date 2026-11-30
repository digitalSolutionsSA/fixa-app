import React from 'react';
import { Wrench, Umbrella, ChevronRight, ShieldCheck, Camera, ArrowRight } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { PRODUCTS, quotePremium, formatRand } from '../lib/insurance';

const LOWEST_PREMIUM = Math.min(...PRODUCTS.map((p) => quotePremium(p, p.minSum).monthly));
const head: React.CSSProperties = { fontFamily: 'var(--font-head)' };

/** Two big entry points at the top of the home page: book a pro, or get insured. */
export const FixCoverHero: React.FC = () => {
  const { navigate } = useApp();
  const tiles = [
    {
      key: 'fix', icon: <Wrench size={22} color="var(--teal)" />, iconBg: 'white',
      title: 'Get it fixed', text: 'Verified local pros, on their way in minutes.', cta: 'Book a pro',
      bg: 'linear-gradient(135deg, var(--teal), var(--teal-dark))', badge: '9 trades',
      onClick: () => navigate('find-provider'),
    },
    {
      key: 'cover', icon: <Umbrella size={22} color="var(--navy)" />, iconBg: 'var(--yellow)',
      title: 'Get it covered', text: 'Home, car & gadget insurance. Claim in-app.', cta: 'Get a quote',
      bg: 'linear-gradient(135deg, var(--navy), var(--navy-light))', badge: `From ${formatRand(LOWEST_PREMIUM)}/m`,
      onClick: () => navigate('consumer-insurance'),
    },
  ];

  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
      {tiles.map((t, i) => (
        <button key={t.key} onClick={t.onClick} className={`animate-in d${i + 1}`}
          style={{ background: t.bg, border: 'none', borderRadius: 'var(--radius-md)', padding: 16, textAlign: 'left', cursor: 'pointer', color: 'white',
            display: 'flex', flexDirection: 'column', gap: 8, boxShadow: 'var(--shadow-md)', minHeight: 170 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 6 }}>
            <div style={{ width: 40, height: 40, borderRadius: 12, background: t.iconBg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{t.icon}</div>
            <span style={{ fontSize: 10, fontWeight: 800, ...head, background: 'rgba(255,255,255,0.18)', padding: '3px 8px', borderRadius: 20, whiteSpace: 'nowrap' }}>{t.badge}</span>
          </div>
          <div style={{ ...head, fontWeight: 900, fontSize: 17, marginTop: 4 }}>{t.title}</div>
          <div style={{ fontSize: 12, opacity: 0.85, lineHeight: 1.4, flex: 1 }}>{t.text}</div>
          <div style={{ ...head, fontWeight: 800, fontSize: 13, display: 'flex', alignItems: 'center', gap: 4 }}>{t.cta} <ChevronRight size={15} /></div>
        </button>
      ))}
    </div>
  );
};

/** "Better together" story: insure → claim → a FIXA pro repairs it. */
export const FixCoverJourney: React.FC = () => {
  const { navigate } = useApp();
  const steps = [
    { icon: <ShieldCheck size={20} color="var(--teal)" />, label: 'Insure it', sub: 'Cover in minutes' },
    { icon: <Camera size={20} color="var(--teal)" />, label: 'Claim it', sub: 'Snap & submit' },
    { icon: <Wrench size={20} color="var(--teal)" />, label: 'Fix it', sub: 'A FIXA pro repairs' },
  ];

  return (
    <div className="card" style={{ padding: 18, background: 'linear-gradient(180deg, var(--teal-light), white 70%)', borderColor: 'transparent' }}>
      <span className="badge badge-yellow">New · Better together</span>
      <div style={{ ...head, fontWeight: 900, fontSize: 19, marginTop: 10, lineHeight: 1.2 }}>
        Insurance that actually fixes things
      </div>
      <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 6, lineHeight: 1.5 }}>
        Burst geyser at 2am? Lodge your claim and book a verified plumber in the same app. No calling around, no waiting for quotes.
      </div>

      <div style={{ display: 'flex', alignItems: 'flex-start', marginTop: 16 }}>
        {steps.map((s, i) => (
          <React.Fragment key={s.label}>
            {i > 0 && <ArrowRight size={16} color="var(--text-muted)" style={{ marginTop: 14, flexShrink: 0 }} />}
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: 4 }}>
              <div style={{ width: 44, height: 44, borderRadius: '50%', background: 'white', border: '1.5px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: 'var(--shadow-sm)' }}>{s.icon}</div>
              <div style={{ ...head, fontWeight: 800, fontSize: 13 }}>{s.label}</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{s.sub}</div>
            </div>
          </React.Fragment>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 16 }}>
        <button className="btn btn-primary btn-sm" onClick={() => navigate('consumer-insurance')}>Get covered</button>
        <button className="btn btn-secondary btn-sm" onClick={() => navigate('consumer-insurance')}>Make a claim</button>
      </div>
    </div>
  );
};
