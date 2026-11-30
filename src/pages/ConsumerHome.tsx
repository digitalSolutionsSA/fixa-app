import React, { useEffect, useState } from 'react';
import {
  Wrench, Zap, Car, ChevronRight, MoreHorizontal, ShieldCheck, CheckCircle2, MapPin,
  Waves, Sun, Hammer, Printer, Shield, ChevronUp,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { supabase } from '../lib/supabase';
import { RatingStars, Avt, NotifBell, ConsumerNav } from '../components/Shared';
import { FixCoverJourney } from '../components/FixAndCover';
import { distanceKm, formatDistanceKm, refreshMyLocation } from '../lib/location';
import type { Provider } from '../types';
import { TRADE_PHOTO } from '../lib/photos';

const DEMO_PROVIDERS: Provider[] = [
  { id: '1', name: "Jason's Plumbing",   trade: 'Plumber',     rating: 4.8, jobCount: 128, distance: '2.1 km', priceFrom: 450, verified: true,  qualVerified: true,  available: true,  initials: 'JP', score: 96 },
  { id: '2', name: 'Maya Electrical',    trade: 'Electrician', rating: 4.8, jobCount: 93,  distance: '3.4 km', priceFrom: 650, verified: true,  qualVerified: true,  available: true,  initials: 'ME', score: 94 },
  { id: '3', name: 'Mike the Handyman',  trade: 'Mechanic',    rating: 4.8, jobCount: 156, distance: '1.8 km', priceFrom: 200, verified: true,  qualVerified: false, available: false, initials: 'MH', score: 91 },
];

/** Photo header for a service tile, with the trade icon in a badge (icon alone if the photo can't load). */
function TilePhoto({ src, icon }: { src?: string; icon: React.ReactNode }) {
  const [failed, setFailed] = React.useState(false);
  if (!src || failed) return <div style={{ paddingTop: 16 }}>{icon}</div>;
  return (
    <div style={{ position: 'relative', width: '100%', height: 84, marginBottom: 18 }}>
      <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
      <div style={{ position: 'absolute', left: '50%', bottom: -18, transform: 'translateX(-50%) scale(0.8)', width: 46, height: 46, borderRadius: '50%', background: 'white', boxShadow: '0 2px 8px rgba(0,0,0,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{icon}</div>
    </div>
  );
}

function getFirstName(name?: string | null) {
  return name?.trim()?.split(' ')[0] || 'there';
}

function getInitials(name?: string | null) {
  if (!name) return '?';
  const parts = name.trim().split(' ').filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
}

function locationMatches(consumerArea: string, providerArea: string): boolean {
  if (!consumerArea || !providerArea) return false;
  const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9\s]/g, '');
  const consumerWords = normalize(consumerArea).split(/\s+/).filter((w) => w.length > 2);
  const providerNorm = normalize(providerArea);
  return consumerWords.some((word) => providerNorm.includes(word));
}

// Providers within this radius of the consumer's GPS fix count as "nearby".
const NEARBY_RADIUS_KM = 40;

export function ConsumerHome() {
  const { navigate, selectProvider, currentUser, isDemo } = useApp();
  const firstName = getFirstName(currentUser?.name);

  const [nearbyProviders, setNearbyProviders] = useState<Provider[]>([]);
  const [consumerArea, setConsumerArea] = useState('');
  const [loadingProviders, setLoadingProviders] = useState(true);
  const [allServices, setAllServices] = useState(false);

  useEffect(() => {
    if (isDemo) {
      setNearbyProviders(DEMO_PROVIDERS.slice(0, 2));
      setLoadingProviders(false);
      return;
    }
    const load = async () => {
      setLoadingProviders(true);
      let userId: string | null = currentUser?.id ?? null;
      if (!userId) {
        const { data: s } = await supabase.auth.getSession();
        userId = s?.session?.user?.id ?? null;
      }
      if (!userId) { setLoadingProviders(false); return; }

      // Live GPS fix → saved to the profile (also where providers are tracked to).
      await refreshMyLocation(userId);

      const { data: profile } = await supabase.from('profiles').select('area, latitude, longitude').eq('id', userId).maybeSingle();
      const area = profile?.area || '';
      const consumerCoords = profile?.latitude != null && profile?.longitude != null
        ? { latitude: profile.latitude, longitude: profile.longitude }
        : null;
      setConsumerArea(area);
      if (!area && !consumerCoords) { setLoadingProviders(false); return; }

      const { data: rows, error } = await supabase
        .from('profiles')
        .select('id, full_name, trade, area, latitude, longitude, score, price_from')
        .eq('role', 'provider');

      if (error || !rows) { setLoadingProviders(false); return; }

      const matched: Provider[] = rows
        .map((row) => {
          const providerCoords = row.latitude != null && row.longitude != null
            ? { latitude: row.latitude, longitude: row.longitude }
            : null;
          const km = consumerCoords && providerCoords ? distanceKm(consumerCoords, providerCoords) : null;
          return { row, km };
        })
        .filter(({ row, km }) => (km != null ? km <= NEARBY_RADIUS_KM : locationMatches(area, row.area || '')))
        .sort((a, b) => (a.km ?? Infinity) - (b.km ?? Infinity))
        .map(({ row, km }) => ({
          id: row.id, name: row.full_name || 'Provider', trade: row.trade || 'General',
          rating: 0, jobCount: 0, distance: km != null ? formatDistanceKm(km) : '—', priceFrom: row.price_from || 0,
          verified: false, qualVerified: false, available: true,
          initials: getInitials(row.full_name), score: row.score || 0,
        }))
        .slice(0, 3);

      setNearbyProviders(matched);
      setLoadingProviders(false);
    };
    load();
  }, [currentUser?.id, isDemo]);

  // Each tile navigates to its OWN dedicated screen — no sessionStorage needed
  const cats = [
    { icon: <Wrench size={30} color="var(--teal)" />,        label: 'Plumber',       sub: 'Fast & reliable',    screen: 'plumber-screen' },
    { icon: <Zap size={30} color="var(--yellow)" fill="var(--yellow)" />, label: 'Electrician', sub: 'Certified pros', screen: 'electrician-screen' },
    { icon: <Car size={30} color="var(--teal)" />,           label: 'Mechanic',      sub: 'Mobile & trusted',   screen: 'mechanic-screen' },
    { icon: <Waves size={28} color="var(--teal)" />,     label: 'Pool Services', sub: 'Clean & maintained', screen: 'pool-services-screen' },
    { icon: <Shield size={28} color="var(--ink)" />,     label: 'Security',      sub: 'Alarms & guarding',  screen: 'security-screen' },
    { icon: <Sun size={28} color="var(--gold-dark)" />,  label: 'Solar',         sub: 'Power & backup',     screen: 'solar-screen' },
    { icon: <Hammer size={28} color="var(--ink)" />,     label: 'Renovation',    sub: 'Build & upgrade',    screen: 'renovation-screen' },
    { icon: <Printer size={28} color="var(--teal)" />,   label: 'Printing',      sub: 'Print & design',     screen: 'printing-screen' },
    { icon: <MoreHorizontal size={28} color="var(--text-secondary)" />, label: 'Other', sub: 'Handyman & more', screen: 'other-screen' },
  ] as const;
  const shownCats = allServices ? cats : cats.slice(0, 3);

  const tile: React.CSSProperties = {
    background: 'white', border: '1px solid var(--border)', borderRadius: 16, padding: '16px 10px 14px', cursor: 'pointer',
    textAlign: 'center', boxShadow: '0 2px 8px rgba(26,43,74,0.06)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
  };
  const photoTile: React.CSSProperties = { ...tile, padding: '0 0 12px', overflow: 'hidden', gap: 4 };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      <div style={{ background: 'var(--brand-grad)', padding: 'calc(14px + env(safe-area-inset-top)) 20px 46px', flexShrink: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '40px 1fr 40px', alignItems: 'center', maxWidth: 700, margin: '0 auto', width: '100%' }}>
          <span />
          <div className="logo-wrap" style={{ alignItems: 'center' }}>
            <span className="logo-main" style={{ fontSize: 40, fontStyle: 'italic' }}>FI<span className="logo-x">X</span>A</span>
            <span style={{ fontFamily: 'var(--font-head)', fontSize: 14, fontWeight: 600, color: 'rgba(255,255,255,0.85)', marginTop: 2 }}>by <b style={{ fontWeight: 900, letterSpacing: 0.5 }}>PUBLICON</b></span>
          </div>
          <div style={{ justifySelf: 'end' }}><NotifBell count={isDemo ? 1 : 0} /></div>
        </div>
      </div>

      <div className="screen" style={{ marginTop: -30, position: 'relative', zIndex: 2 }}>
        <div className="screen-content" style={{ paddingTop: 0 }}>

          {/* Greeting + services card */}
          <div className="p-card animate-in" style={{ padding: '18px 14px 0', borderRadius: 22 }}>
            <div style={{ padding: '0 6px' }}>
              <div style={{ fontFamily: 'var(--font-head)', fontWeight: 900, fontSize: 22, color: 'var(--ink)' }}>Hi, {firstName} 👋</div>
              <div style={{ color: 'var(--text-secondary)', fontSize: 16, marginTop: 2 }}>What service do you need today?</div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 14 }}>
              {shownCats.map((c) => (
                <button key={c.label} onClick={() => navigate(c.screen as any)} style={photoTile}>
                  <TilePhoto src={TRADE_PHOTO[c.label]} icon={c.icon} />
                  <div style={{ fontFamily: 'var(--font-head)', fontWeight: 800, fontSize: 17, color: 'var(--ink)' }}>{c.label}</div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: -4 }}>{c.sub}</div>
                </button>
              ))}
              <button onClick={() => setAllServices((v) => !v)} style={{ ...tile, justifyContent: 'center', background: 'var(--teal-light)' }}>
                {allServices ? <ChevronUp size={30} color="var(--teal)" /> : <CheckCircle2 size={30} color="white" fill="var(--teal)" />}
                <div style={{ fontFamily: 'var(--font-head)', fontWeight: 800, fontSize: 17, color: 'var(--ink)' }}>{allServices ? 'Fewer' : 'More Services'}</div>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: -4 }}>{allServices ? 'Show less' : `${cats.length - 3} more trades`}</div>
              </button>
            </div>
            <button onClick={() => navigate('consumer-insurance')}
              style={{ margin: '12px -14px 0', width: 'calc(100% + 28px)', border: 'none', cursor: 'pointer', background: 'var(--brand-grad)', color: 'white', padding: '13px 18px', display: 'flex', alignItems: 'center', gap: 10, fontFamily: 'var(--font-head)', fontWeight: 700, fontSize: 16 }}>
              <ShieldCheck size={20} />
              <span style={{ flex: 1, textAlign: 'left' }}>Protect your home &amp; car</span>
              <ChevronRight size={20} />
            </button>
          </div>

          {/* Trust row */}
          <button onClick={() => navigate('find-provider')} className="p-card"
            style={{ display: 'flex', alignItems: 'center', gap: 14, width: '100%', cursor: 'pointer', textAlign: 'left', padding: '14px 16px' }}>
            <ShieldCheck size={34} color="white" fill="var(--ink)" style={{ flexShrink: 0 }} />
            <div style={{ flex: 1, fontSize: 16, color: 'var(--ink)', lineHeight: 1.3 }}>All providers are verified &amp; background checked</div>
            <ChevronRight size={20} color="var(--ink)" />
          </button>

          {/* Emergency */}
          <button onClick={() => navigate('consumer-safety')}
            style={{ background: 'linear-gradient(180deg, var(--red-panic), var(--red-panic))', border: 'none', borderRadius: 16, padding: '14px 20px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, width: '100%', cursor: 'pointer', boxShadow: '0 4px 14px rgba(229,62,62,0.3)', color: 'white', fontFamily: 'var(--font-head)', fontWeight: 700, fontSize: 18 }}>
            <MapPin size={22} fill="white" color="var(--red-panic)" />
            Emergency? Tap for help →
          </button>

          {/* Recently Booked */}
          <div>
            <div className="section-row">
              <div className="section-title" style={{ marginBottom: 0 }}>Recently Booked</div>
              {isDemo && <button onClick={() => navigate('consumer-bookings')} style={{ fontFamily: 'var(--font-head)', fontWeight: 700, fontSize: 13, color: 'var(--teal)', background: 'none', border: 'none', cursor: 'pointer' }}>View all</button>}
            </div>
            {isDemo ? (
              <button className="provider-row" onClick={() => { selectProvider(DEMO_PROVIDERS[0]); navigate('provider-arrived'); }}>
                <Avt initials="SE" size={50} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontFamily: 'var(--font-head)', fontWeight: 800, fontSize: 15 }}>Sipho the Electrician</div>
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>Plug repair · Completed</div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                    <span className="badge badge-green">Completed</span>
                    <RatingStars rating={5} size={12} />
                  </div>
                </div>
                <ChevronRight size={16} color="var(--text-muted)" />
              </button>
            ) : (
              <div className="card" style={{ textAlign: 'center', padding: '20px 16px' }}>
                <div style={{ fontFamily: 'var(--font-head)', fontWeight: 800, fontSize: 15 }}>No bookings yet</div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 6, lineHeight: 1.5 }}>Your real bookings will appear here after you request and complete jobs in the app.</div>
              </div>
            )}
          </div>

          {/* Top Providers Near You */}
          <div>
            <div className="section-row">
              <div className="section-title" style={{ marginBottom: 0 }}>Top Providers Near You</div>
              {(isDemo || nearbyProviders.length > 0) && (
                <button onClick={() => navigate('find-provider')} style={{ fontFamily: 'var(--font-head)', fontWeight: 700, fontSize: 13, color: 'var(--teal)', background: 'none', border: 'none', cursor: 'pointer' }}>View all</button>
              )}
            </div>

            {isDemo && DEMO_PROVIDERS.slice(0, 2).map((p, i) => (
              <button key={p.id} className="provider-row" style={{ marginBottom: i === 0 ? 10 : 0 }} onClick={() => { selectProvider(p); navigate('find-provider'); }}>
                <Avt initials={p.initials} size={48} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontFamily: 'var(--font-head)', fontWeight: 800, fontSize: 15 }}>{p.name}</div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 3 }}>
                    <RatingStars rating={p.rating} size={12} />
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>({p.jobCount} jobs)</span>
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>· {p.distance}</span>
                  </div>
                  <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                    {p.verified && <span className="badge badge-green" style={{ fontSize: 10 }}>✓ ID Verified</span>}
                    {p.available && <span className="badge badge-teal" style={{ fontSize: 10 }}>● Available</span>}
                  </div>
                </div>
                <div style={{ fontFamily: 'var(--font-head)', fontWeight: 800, fontSize: 14 }}>From R{p.priceFrom}</div>
              </button>
            ))}

            {!isDemo && loadingProviders && (
              <div className="card" style={{ textAlign: 'center', padding: '18px 16px', color: 'var(--text-secondary)', fontSize: 13 }}>Finding providers near you…</div>
            )}
            {!isDemo && !loadingProviders && !consumerArea && (
              <div className="card" style={{ textAlign: 'center', padding: '20px 16px' }}>
                <div style={{ fontFamily: 'var(--font-head)', fontWeight: 800, fontSize: 15 }}>📍 No location set</div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 6, lineHeight: 1.5 }}>Set your area in <strong>Profile → Personal Information</strong> to see nearby providers.</div>
                <button className="btn btn-primary" style={{ marginTop: 12, fontSize: 13 }} onClick={() => navigate('consumer-profile' as any)}>Set My Location</button>
              </div>
            )}
            {!isDemo && !loadingProviders && consumerArea && nearbyProviders.length === 0 && (
              <div className="card" style={{ textAlign: 'center', padding: '20px 16px' }}>
                <div style={{ fontFamily: 'var(--font-head)', fontWeight: 800, fontSize: 15 }}>No providers near {consumerArea} yet</div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 6, lineHeight: 1.5 }}>Check back soon as more providers join your area.</div>
              </div>
            )}
            {!isDemo && !loadingProviders && nearbyProviders.map((p, i) => (
              <button key={p.id} className="provider-row" style={{ marginBottom: i < nearbyProviders.length - 1 ? 10 : 0 }} onClick={() => { selectProvider(p); navigate('find-provider'); }}>
                <Avt initials={p.initials} size={48} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontFamily: 'var(--font-head)', fontWeight: 800, fontSize: 15 }}>{p.name}</div>
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>{p.trade}</div>
                  <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                    <span className="badge badge-teal" style={{ fontSize: 10 }}>● Available</span>
                  </div>
                </div>
                {p.priceFrom > 0 && <div style={{ fontFamily: 'var(--font-head)', fontWeight: 800, fontSize: 14, flexShrink: 0 }}>From R{p.priceFrom}</div>}
              </button>
            ))}
          </div>

          {/* Insurance + installers, better together */}
          <FixCoverJourney />

        </div>
      </div>
      <ConsumerNav />
    </div>
  );
}