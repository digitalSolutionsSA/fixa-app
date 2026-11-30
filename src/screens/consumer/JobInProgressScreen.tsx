import React, { useEffect, useState } from 'react';
import { Navigation, Wrench, MapPin, AlertTriangle, MessageCircle, Phone, Briefcase, Loader2, ChevronRight } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { AppHeader, ConsumerNav, RatingStars, Avt, PanicBanner } from '../../components/Shared';
import { getSafeSelectedProvider } from './providers';
import { ProviderDetailsSheet } from '../../components/ProviderDetailsSheet';
import type { Provider } from '../../types';
import { getConsumerJobs, getJob, type DbJob } from '../../lib/jobs';
import { TrackingMap } from '../../components/TrackingMap';
import { supabase } from '../../lib/supabase';
import { JobChat } from '../../components/JobChat';

export const JobInProgressScreen: React.FC = () => {
  const { navigate, triggerPanic, selectedProvider, isDemo, currentUser } = useApp();
  const [activeJob, setActiveJob] = useState<DbJob | null>(null);
  const [loading, setLoading] = useState(true);
  const [viewingProvider, setViewingProvider] = useState<Provider | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [providerPhone, setProviderPhone] = useState<string | null>(null);
  const [trackingOpen, setTrackingOpen] = useState(false);
  const activeJobRef = React.useRef(activeJob);
  activeJobRef.current = activeJob;

  // Keep the steps current (on the way / arrived) while this screen is open
  useEffect(() => {
    if (!activeJob?.id) return;
    const t = setInterval(async () => {
      const fresh = await getJob(activeJob.id);
      if (fresh) setActiveJob(fresh.status === 'active' ? fresh : null);
    }, 20000);
    return () => clearInterval(t);
  }, [activeJob?.id]);

  useEffect(() => {
    if (isDemo) { setLoading(false); return; }
    if (!currentUser?.id) { setLoading(false); return; }
    const uid = currentUser.id;
    const load = () => getConsumerJobs(uid).then((jobs) => {
      const job = jobs.find((j) => j.status === 'active') ?? null;
      setActiveJob((cur) => (cur?.id === job?.id && cur ? cur : job));
      setLoading(false);
    });
    load();
    // While waiting for a provider to accept, check again so tracking appears by itself.
    const t = setInterval(() => { if (!activeJobRef.current) load(); }, 10000);
    return () => clearInterval(t);
  }, [currentUser?.id, isDemo]);

  // Provider's phone for the Call button (only once the job is accepted)
  useEffect(() => {
    if (!activeJob?.provider_id) { setProviderPhone(null); return; }
    supabase.from('profiles').select('phone').eq('id', activeJob.provider_id).maybeSingle()
      .then(({ data }) => setProviderPhone(data?.phone || null));
  }, [activeJob?.provider_id]);

  const demoProvider = getSafeSelectedProvider(selectedProvider, isDemo);

  const fmt = (iso: string) =>
    new Date(iso).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  const enRoute = activeJob?.en_route_at ?? null;
  const arrived = activeJob?.arrived_at ?? null;

  const steps: { label: string; time: string | null; state: 'done' | 'active' | 'idle' }[] = isDemo
    ? [
        { label: 'Job Confirmed',     time: '09:10', state: 'done'   },
        { label: 'Provider On Route', time: '09:35', state: 'done'   },
        { label: 'Arrived',           time: null,    state: 'active' },
        { label: 'Job Complete',      time: null,    state: 'idle'   },
      ]
    : [
        { label: 'Job Requested', time: activeJob ? fmt(activeJob.created_at) : null, state: 'done' },
        { label: 'Job Accepted',  time: activeJob ? fmt(activeJob.updated_at) : null, state: 'done' },
        { label: 'On the Way',    time: enRoute ? fmt(enRoute) : null, state: enRoute ? 'done' : 'active' },
        { label: 'Arrived',       time: arrived ? fmt(arrived) : null, state: arrived ? 'done' : enRoute ? 'active' : 'idle' },
        { label: 'Job Complete',  time: null,                          state: arrived ? 'active' : 'idle' },
      ];

  if (loading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
        <AppHeader title="Job in Progress" back="consumer-home" />
        <div className="screen"><div className="screen-content">
          <div className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 32 }}>
            <Loader2 size={20} color="var(--teal)" style={{ animation: 'spin 0.8s linear infinite' }} />
            <span style={{ fontSize: 14, color: 'var(--text-secondary)' }}>Loading…</span>
          </div>
        </div></div>
        <ConsumerNav />
      </div>
    );
  }

  // No active job
  if (!isDemo && !activeJob) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
        <AppHeader title="Job in Progress" back="consumer-home" />
        <div className="screen"><div className="screen-content">
          <div className="empty-state">
            <Briefcase size={40} />
            <div style={{ fontFamily: 'var(--font-head)', fontWeight: 700, fontSize: 16 }}>No active job</div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', textAlign: 'center', maxWidth: 320 }}>
              Once a provider accepts your request, your active job will appear here.
            </div>
            <button className="btn btn-primary" onClick={() => navigate('find-provider')}>Find a Provider</button>
          </div>
        </div></div>
        <ConsumerNav />
      </div>
    );
  }

  // Display name/initials/trade — from real job or demo provider
  const providerName  = isDemo ? demoProvider?.name  ?? 'Provider'   : activeJob!.provider_name;
  const providerTrade = isDemo ? demoProvider?.trade  ?? ''           : activeJob!.provider_trade;
  const providerPrice = isDemo ? demoProvider?.priceFrom ?? 0         : activeJob!.price;
  const initials = providerName.trim().split(' ').map((w: string) => w[0] || '').join('').slice(0, 2).toUpperCase();
  const demoRating = demoProvider?.rating ?? 0;

  const openProviderProfile = () => {
    setViewingProvider(isDemo ? demoProvider : {
      id: activeJob!.provider_id, name: providerName, trade: providerTrade, rating: 0, jobCount: 0,
      distance: '—', priceFrom: 0, verified: false, qualVerified: false, available: true, initials,
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      <AppHeader
        title="Job in Progress"
        back="consumer-bookings"
        right={<button className="back-btn"><Navigation size={16} color="white" /></button>}
      />
      <PanicBanner />

      <div className="screen">
        {/* Map placeholder (demo only — there is no live provider location yet) */}
        {isDemo && <div className="map-bg" style={{ height: 220, margin: '16px', borderRadius: 'var(--radius-md)', flexShrink: 0 }}>
          <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0 }}>
            <polyline points="60,180 110,130 170,90 220,60" stroke="var(--teal)" strokeWidth="3" strokeDasharray="7,5" fill="none" strokeLinecap="round" />
          </svg>
          <div style={{ position: 'absolute', left: '18%', top: '72%', transform: 'translate(-50%,-50%)' }}>
            <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'var(--teal)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: 'var(--shadow-md)', border: '2px solid white' }}>
              <Wrench size={16} color="white" />
            </div>
          </div>
          <div style={{ position: 'absolute', right: '18%', top: '22%', transform: 'translate(50%,-50%)' }}>
            <div style={{ width: 32, height: 32, borderRadius: '50%', background: 'var(--green)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: 'var(--shadow-md)' }}>
              <MapPin size={15} color="white" />
            </div>
          </div>
          <div style={{ position: 'absolute', top: 12, right: 12, width: 48, height: 48, borderRadius: '50%', background: 'var(--teal)', border: '3px solid white', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: 'var(--shadow-lg)' }}>
            <span style={{ fontFamily: 'var(--font-head)', fontWeight: 800, color: 'white', fontSize: 14 }}>{initials}</span>
          </div>
          <div style={{ position: 'absolute', bottom: 12, left: 12, background: 'white', borderRadius: 10, padding: '6px 12px', boxShadow: 'var(--shadow-md)' }}>
            <span style={{ fontFamily: 'var(--font-head)', fontWeight: 700, fontSize: 13, color: 'var(--text-primary)' }}>
              ETA: <span style={{ color: 'var(--green)' }}>12 min</span>
            </span>
          </div>
        </div>}

        <div className="screen-content" style={isDemo ? { paddingTop: 0 } : undefined}>
          {/* Progress steps */}
          <div className="card animate-in">
            <div style={{ fontFamily: 'var(--font-head)', fontWeight: 900, fontSize: 18 }}>
              {isDemo || (enRoute && !arrived)
                ? `${providerName.split("'")[0].split(' ')[0]} is on the way`
                : arrived ? `${providerName} has arrived` : `${providerName} accepted your job`}
            </div>
            {isDemo && (
              <div style={{ fontSize: 14, color: 'var(--text-secondary)', marginTop: 3 }}>
                Arriving in <strong style={{ color: 'var(--green)' }}>12 minutes</strong>
              </div>
            )}
            {!isDemo && activeJob && (
              <div style={{ marginTop: 6, fontSize: 13, color: 'var(--text-muted)' }}>
                {activeJob.title} · {activeJob.location}
              </div>
            )}
            <div className="divider" />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {steps.map((s, i) => (
                <React.Fragment key={s.label}>
                  <div className="step-item" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div className={`step-dot ${s.state}`} />
                    <span style={{ flex: 1, fontFamily: 'var(--font-head)', fontWeight: s.state !== 'idle' ? 700 : 500, fontSize: 14, color: s.state !== 'idle' ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                      {s.label}
                    </span>
                    <span style={{ fontSize: 12, color: 'var(--text-muted)', fontWeight: 600 }}>{s.time || '—'}</span>
                  </div>
                  {i < steps.length - 1 && <div className={`step-line ${s.state === 'done' ? 'done' : 'idle'}`} />}
                </React.Fragment>
              ))}
            </div>
          </div>

          {/* Provider card */}
          <button className="card d1 animate-in" onClick={openProviderProfile} style={{ display: 'flex', gap: 12, alignItems: 'center', width: '100%', border: 'none', cursor: 'pointer', textAlign: 'left', color: 'var(--text-primary)' }}>
            <Avt initials={initials} size={52} />
            <div style={{ flex: 1 }}>
              <div style={{ fontFamily: 'var(--font-head)', fontWeight: 800, fontSize: 15 }}>{providerName}</div>
              {isDemo && demoRating > 0 && <RatingStars rating={demoRating} />}
              <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                <span className="badge badge-gray" style={{ fontSize: 10 }}>{providerTrade}</span>
              </div>
            </div>
            {providerPrice > 0 && (
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontFamily: 'var(--font-head)', fontWeight: 900, fontSize: 18 }}>R{providerPrice}</div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>In-App</div>
              </div>
            )}
            <ChevronRight size={18} color="var(--text-muted)" />
          </button>

          {/* Panic button */}
          {!isDemo && activeJob && enRoute && !arrived && (
            <button onClick={() => setTrackingOpen(true)} className="btn btn-primary btn-full btn-lg animate-in" style={{ gap: 10 }}>
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: 'var(--green-live)', boxShadow: '0 0 0 4px rgba(74,222,128,0.3)' }} />
              Track {providerName.split(' ')[0]} live on the map
            </button>
          )}

          <button onClick={triggerPanic} className="btn btn-danger btn-full panic-pulse d2 animate-in" style={{ fontSize: 16, padding: '18px', gap: 10 }}>
            <AlertTriangle size={22} /> Panic / Emergency
          </button>
          <p style={{ textAlign: 'center', fontSize: 12, color: 'var(--text-muted)', marginTop: -6 }}>
            Tap if you feel unsafe – help will be sent immediately. No guarantee of response times.
          </p>

          {/* Actions */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 12 }}>
            {[
              { icon: <MessageCircle size={22} />, label: 'Chat', onClick: isDemo ? undefined : () => setChatOpen(true) },
              { icon: <Phone size={22} />, label: 'Call', onClick: providerPhone ? () => { window.location.href = `tel:${providerPhone.replace(/\s/g, '')}`; } : undefined },
              { icon: <Navigation size={22} />, label: 'Track', onClick: isDemo || !activeJob ? undefined : () => setTrackingOpen(true) },
            ].map((a) => (
              <button key={a.label} className="card" onClick={a.onClick} disabled={!a.onClick} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, cursor: a.onClick ? 'pointer' : 'default', border: 'none', padding: '16px 8px', opacity: a.onClick ? 1 : 0.45 }}>
                <div style={{ color: 'var(--teal)' }}>{a.icon}</div>
                <span style={{ fontFamily: 'var(--font-head)', fontWeight: 700, fontSize: 13, color: 'var(--text-secondary)' }}>{a.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {viewingProvider && <ProviderDetailsSheet provider={viewingProvider} onClose={() => setViewingProvider(null)} />}
      {trackingOpen && activeJob && (
        <TrackingMap job={activeJob} onClose={() => setTrackingOpen(false)} onJobUpdated={setActiveJob} />
      )}
      {chatOpen && activeJob && currentUser?.id && (
        <JobChat job={activeJob} currentUserId={currentUser.id} otherName={activeJob.provider_name} onClose={() => setChatOpen(false)} />
      )}

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      <ConsumerNav />
    </div>
  );
};
