import React from 'react';
import { Home, Briefcase, DollarSign, User, MapPin, Shield, Bell, ChevronLeft, AlertTriangle, Star, BarChart2, ShieldCheck } from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import type { Screen } from '../types';
import { DEMO_FACES } from '../lib/photos';

export const FIXALogo: React.FC<{ size?: 'sm'|'md'|'lg' }> = ({ size = 'md' }) => {
  const fs = size === 'sm' ? 20 : size === 'md' ? 26 : 38;
  return (
    <div className="logo-wrap">
      <span className="logo-main" style={{ fontSize: fs }}>FI<span className="logo-x">X</span>A</span>
      <span className="logo-sub">by PUBLICON</span>
    </div>
  );
};

export const RatingStars: React.FC<{ rating: number; size?: number }> = ({ rating, size = 13 }) => (
  <span style={{ display:'inline-flex', alignItems:'center', gap:3 }}>
    <Star size={size} fill="var(--yellow)" color="var(--yellow)" />
    <span style={{ fontFamily:'var(--font-head)', fontWeight:700, fontSize:size, color:'var(--text-primary)' }}>{rating.toFixed(1)}</span>
  </span>
);

/** Round avatar: a photo when there is one (demo providers get placeholder faces), otherwise initials. */
export const Avt: React.FC<{ initials: string; size?: number; bg?: string; photo?: string | null }> = ({ initials, size = 48, bg, photo }) => {
  const { isDemo } = useApp();
  const [failed, setFailed] = React.useState(false);
  const src = photo || (isDemo ? DEMO_FACES[initials] : undefined);
  if (src && !failed) {
    return <img src={src} alt="" onError={() => setFailed(true)} className="avatar" style={{ width:size, height:size, objectFit:'cover', boxShadow:'0 0 0 2px white, 0 2px 6px rgba(0,0,0,0.12)' }} />;
  }
  return (
    <div className="avatar" style={{ width:size, height:size, fontSize:size*0.36, background: bg || undefined }}>
      {initials}
    </div>
  );
};

export const NotifBell: React.FC<{ count?: number }> = ({ count }) => {
  const { navigate, unreadNotifCount } = useApp();
  const display = count !== undefined ? count : unreadNotifCount;
  return (
    <button
      onClick={() => navigate('notifications')}
      style={{ position:'relative', cursor:'pointer', background:'none', border:'none', padding:4 }}
    >
      <Bell size={22} color="white" />
      {display > 0 && (
        <span style={{ position:'absolute', top:-2, right:-2, background:'var(--red-panic)', color:'white', fontSize:9, fontWeight:800, minWidth:15, height:15, borderRadius:8, display:'flex', alignItems:'center', justifyContent:'center', fontFamily:'var(--font-head)', padding:'0 3px' }}>
          {display > 99 ? '99+' : display}
        </span>
      )}
    </button>
  );
};

export const AppHeader: React.FC<{
  title?: string;
  back?: Screen;
  onBack?: () => void;
  showLogo?: boolean;
  right?: React.ReactNode;
  sub?: React.ReactNode;
  gold?: boolean;
}> = ({ title, back, onBack, showLogo, right, sub, gold }) => {
  const { navigate } = useApp();
  const hasBack = !!back || !!onBack;
  return (
    <div style={{ background:'var(--brand-grad)', flexShrink:0, boxShadow:'0 2px 10px rgba(0,0,0,0.18)', zIndex:10, paddingTop:'env(safe-area-inset-top)' }}>
      <div style={{ height:60, display:'grid', gridTemplateColumns:'44px 1fr 44px', alignItems:'center', gap:8, padding:'0 14px', maxWidth:760, margin:'0 auto' }}>
        <div>
          {hasBack && (
            <button className="back-btn" aria-label="Back" onClick={() => (onBack ? onBack() : navigate(back!))} style={{ background:'transparent' }}>
              <ChevronLeft size={26} color="white" />
            </button>
          )}
        </div>
        {showLogo ? <div style={{ justifySelf:'center' }}><FIXALogo /></div> : (
          <h2 style={{ fontFamily:'var(--font-head)', fontWeight:800, fontSize:20, color: gold ? 'var(--gold)' : 'white', textAlign:'center', whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{title}</h2>
        )}
        <div style={{ justifySelf:'end' }}>{right !== undefined ? right : <NotifBell />}</div>
      </div>
      {sub && <div style={{ padding:'0 20px 14px', maxWidth:760, margin:'0 auto' }}>{sub}</div>}
    </div>
  );
};

export const PanicBanner: React.FC = () => {
  const { panicActive, dismissPanic } = useApp();
  if (!panicActive) return null;
  return (
    <div style={{ background:'var(--red-panic)', padding:'12px 20px', display:'flex', alignItems:'center', gap:10, flexShrink:0, animation:'fadeIn 0.3s ease' }}>
      <AlertTriangle size={18} color="white" />
      <div style={{ flex:1 }}>
        <div style={{ fontFamily:'var(--font-head)', fontWeight:800, color:'white', fontSize:13 }}>🚨 Emergency Alert Sent</div>
        <div style={{ fontSize:11, color:'rgba(255,255,255,0.85)', marginTop:1 }}>Your trusted contact & admin have been notified. GPS logged.</div>
      </div>
      <button onClick={dismissPanic} style={{ background:'rgba(255,255,255,0.2)', border:'none', borderRadius:8, padding:'6px 12px', color:'white', fontFamily:'var(--font-head)', fontWeight:700, fontSize:12, cursor:'pointer' }}>Dismiss</button>
    </div>
  );
};

export const ConsumerNav: React.FC = () => {
  const { screen, navigate } = useApp();
  const items: { label:string; icon:React.ReactNode; screen:Screen }[] = [
    { label:'Home',     icon:<Home size={22}/>,     screen:'consumer-home' },
    { label:'Bookings', icon:<Briefcase size={22}/>, screen:'consumer-bookings' },
    { label:'Protect',  icon:<ShieldCheck size={22}/>, screen:'consumer-insurance' },
    { label:'Track',    icon:<MapPin size={22}/>,    screen:'job-in-progress' },
    { label:'Profile',  icon:<User size={22}/>,      screen:'consumer-profile' },
  ];
  return (
    <div className="bottom-nav">
      {items.map(i => (
        <button key={i.screen} className={`nav-item ${screen===i.screen?'active':''}`} onClick={() => navigate(i.screen)}>
          {i.icon}<span>{i.label}</span>
        </button>
      ))}
    </div>
  );
};

export const ProviderNav: React.FC = () => {
  const { screen, navigate, isDemo } = useApp();
  // Job badge comes from ProviderHomeScreen stats — use 0 here, each screen updates its own state
  const items: { label:string; icon:React.ReactNode; screen:Screen }[] = [
    { label:'Home',     icon:<Home size={22}/>,       screen:'provider-home' },
    { label:'Jobs',     icon:<Briefcase size={22}/>,  screen:'provider-jobs' },
    { label:'Earnings', icon:<DollarSign size={22}/>, screen:'provider-earnings' },
    { label:'Ranking',  icon:<BarChart2 size={22}/>,  screen:'provider-ranking' },
    { label:'Profile',  icon:<User size={22}/>,       screen:'provider-profile' },
  ];
  return (
    <div className="bottom-nav">
      {items.map(i => (
        <button key={i.screen} className={`nav-item ${screen===i.screen?'active':''}`} onClick={() => navigate(i.screen)}>
          {i.icon}<span>{i.label}</span>
        </button>
      ))}
    </div>
  );
};
