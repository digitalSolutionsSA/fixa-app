import React, { useState } from 'react';
import { photo as PHOTO } from '../lib/photos';

/**
 * Hero images for insurance & asset screens. Shows the placeholder photo for each kind
 * (src/lib/photos.ts), or a `photo` you pass; falls back to the SVG illustration below
 * if the image can't load (offline).
 */
export type SceneKind = 'home' | 'buildings' | 'vehicle' | 'gadget' | 'geyser';

const House: React.FC = () => (
  <>
    <defs>
      <linearGradient id="hs-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#1E3350" />
        <stop offset="0.55" stopColor="#56698F" />
        <stop offset="1" stopColor="#F0A55C" />
      </linearGradient>
      <linearGradient id="hs-win" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#FFE3A3" />
        <stop offset="1" stopColor="#F59E42" />
      </linearGradient>
      <linearGradient id="hs-pool" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#5FD0EE" />
        <stop offset="1" stopColor="#1E7FA6" />
      </linearGradient>
      <radialGradient id="hs-glow" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stopColor="#FFC870" stopOpacity="0.55" />
        <stop offset="1" stopColor="#FFC870" stopOpacity="0" />
      </radialGradient>
    </defs>
    <rect width="400" height="200" fill="url(#hs-sky)" />
    <circle cx="70" cy="40" r="1.2" fill="white" opacity=".7" /><circle cx="120" cy="25" r="1" fill="white" opacity=".6" /><circle cx="330" cy="30" r="1.2" fill="white" opacity=".6" />
    <path d="M0 150 Q80 120 160 140 T400 132 V200 H0Z" fill="#2B3A4F" />
    <ellipse cx="230" cy="120" rx="140" ry="60" fill="url(#hs-glow)" />
    {/* trees */}
    <rect x="62" y="118" width="5" height="34" fill="#1B2430" />
    <circle cx="64" cy="112" r="20" fill="#20332A" /><circle cx="50" cy="122" r="14" fill="#1D2E26" />
    <rect x="352" y="112" width="4" height="40" fill="#1B2430" />
    <circle cx="354" cy="106" r="17" fill="#20332A" />
    {/* house */}
    <rect x="128" y="74" width="196" height="8" rx="1" fill="#2A2E35" />
    <rect x="138" y="82" width="178" height="72" fill="#ECE6DB" />
    <rect x="166" y="44" width="128" height="7" rx="1" fill="#2A2E35" />
    <rect x="174" y="51" width="112" height="23" fill="#F4F0E8" />
    <rect x="180" y="55" width="44" height="17" fill="url(#hs-win)" />
    <rect x="230" y="55" width="50" height="17" fill="url(#hs-win)" />
    <rect x="146" y="92" width="62" height="58" fill="url(#hs-win)" />
    <rect x="214" y="92" width="44" height="58" fill="url(#hs-win)" />
    <rect x="264" y="92" width="44" height="58" fill="#7A4E33" />
    {[272, 280, 288, 296].map((x) => <rect key={x} x={x} y="92" width="1.5" height="58" fill="#5E3B26" />)}
    {[166, 187, 236].map((x) => <rect key={x} x={x} y="92" width="2" height="58" fill="#3A3A3A" opacity=".55" />)}
    <rect x="200" y="55" width="1.5" height="17" fill="#3A3A3A" opacity=".5" /><rect x="255" y="55" width="1.5" height="17" fill="#3A3A3A" opacity=".5" />
    {/* lawn + pool */}
    <rect x="0" y="152" width="400" height="48" fill="#24372B" />
    <rect x="112" y="162" width="228" height="22" rx="3" fill="url(#hs-pool)" />
    <rect x="150" y="166" width="70" height="3" rx="1.5" fill="#FFE3A3" opacity=".55" />
    <rect x="232" y="172" width="50" height="2.5" rx="1.2" fill="#FFE3A3" opacity=".4" />
    <rect x="108" y="158" width="236" height="4" fill="#D9D2C4" />
  </>
);

const Vehicle: React.FC = () => (
  <>
    <defs>
      <linearGradient id="vs-sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#1C2A3A" />
        <stop offset="0.6" stopColor="#4C6A84" />
        <stop offset="1" stopColor="#C88A4E" />
      </linearGradient>
      <linearGradient id="vs-body" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#4A5260" />
        <stop offset="0.45" stopColor="#262B33" />
        <stop offset="1" stopColor="#14171C" />
      </linearGradient>
      <linearGradient id="vs-glass" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#9FC3D9" />
        <stop offset="1" stopColor="#3D5A70" />
      </linearGradient>
      <linearGradient id="vs-beam" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#FFF6C8" stopOpacity=".7" />
        <stop offset="1" stopColor="#FFF6C8" stopOpacity="0" />
      </linearGradient>
    </defs>
    <rect width="400" height="200" fill="url(#vs-sky)" />
    <path d="M0 120 L60 104 L110 116 L170 98 L240 112 L300 96 L400 110 V140 H0Z" fill="#2A3A4A" opacity=".8" />
    <rect x="0" y="140" width="400" height="60" fill="#1A2129" />
    <rect x="0" y="176" width="400" height="3" fill="#C9A36A" opacity=".35" />
    {Array.from({ length: 26 }).map((_, i) => (
      <line key={i} x1={i * 17} y1={(i * 37) % 120} x2={i * 17 - 6} y2={((i * 37) % 120) + 16} stroke="white" strokeOpacity=".18" strokeWidth="1" />
    ))}
    {/* headlight beam */}
    <polygon points="352,116 400,100 400,150" fill="url(#vs-beam)" />
    {/* SUV */}
    <ellipse cx="205" cy="166" rx="160" ry="8" fill="black" opacity=".45" />
    <path d="M44 150 L44 126 Q46 110 70 106 L126 100 L160 72 Q168 65 182 65 L296 65 Q309 65 316 75 L336 100 L356 104 Q368 107 368 122 L368 148 Q368 156 360 156 L52 156 Q44 156 44 150Z" fill="url(#vs-body)" />
    <path d="M140 100 L168 76 L236 76 L236 100Z" fill="url(#vs-glass)" />
    <path d="M244 76 L298 76 Q304 76 308 82 L322 100 L244 100Z" fill="url(#vs-glass)" />
    <rect x="44" y="118" width="324" height="2" fill="#7B8594" opacity=".6" />
    <rect x="352" y="112" width="16" height="7" rx="3" fill="#FFF6C8" />
    <rect x="44" y="114" width="10" height="7" rx="2" fill="#E0463C" />
    <rect x="250" y="128" width="40" height="10" rx="1.5" fill="#E9EDF2" />
    {[110, 300].map((cx) => (
      <g key={cx}>
        <circle cx={cx} cy="156" r="23" fill="#0D0F12" />
        <circle cx={cx} cy="156" r="13" fill="#A5AEB9" />
        <circle cx={cx} cy="156" r="5" fill="#59616C" />
      </g>
    ))}
  </>
);

const Gadget: React.FC = () => (
  <>
    <defs>
      <linearGradient id="gs-bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#2AA8AE" /><stop offset="1" stopColor="#156E73" />
      </linearGradient>
    </defs>
    <rect width="400" height="200" fill="url(#gs-bg)" />
    <circle cx="320" cy="40" r="80" fill="white" opacity=".05" />
    <rect x="70" y="60" width="150" height="100" rx="8" fill="#1C2430" />
    <rect x="78" y="68" width="134" height="80" rx="3" fill="#7EC8DD" opacity=".85" />
    <rect x="56" y="160" width="178" height="8" rx="4" fill="#2B3644" />
    <rect x="252" y="40" width="72" height="130" rx="12" fill="#11161D" />
    <rect x="258" y="50" width="60" height="110" rx="6" fill="#F3B748" opacity=".9" />
    <path d="M262 58 L300 100 L286 150" stroke="white" strokeWidth="2" fill="none" opacity=".6" />
  </>
);

const Geyser: React.FC = () => (
  <>
    <defs>
      <linearGradient id="gy-bg" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#1B8A8F" /><stop offset="1" stopColor="#156E73" />
      </linearGradient>
      <linearGradient id="gy-tank" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stopColor="#C9D2DC" /><stop offset=".5" stopColor="#F5F8FB" /><stop offset="1" stopColor="#AEB9C5" />
      </linearGradient>
    </defs>
    <rect width="400" height="200" fill="url(#gy-bg)" />
    <rect x="110" y="62" width="180" height="76" rx="38" fill="url(#gy-tank)" />
    <rect x="150" y="40" width="8" height="24" fill="#B87333" /><rect x="240" y="40" width="8" height="24" fill="#B87333" />
    <rect x="140" y="36" width="118" height="8" rx="4" fill="#B87333" />
    {[[170, 160], [205, 172], [240, 158], [190, 186]].map(([x, y], i) => (
      <path key={i} d={`M${x} ${y - 12} Q${x + 7} ${y} ${x} ${y + 4} Q${x - 7} ${y} ${x} ${y - 12}Z`} fill="#6FD3F0" />
    ))}
  </>
);

export const Scene: React.FC<{
  kind: SceneKind;
  height?: number | string;
  radius?: number;
  photo?: string | null;
  style?: React.CSSProperties;
  children?: React.ReactNode;
}> = ({ kind, height = 150, radius = 0, photo, style, children }) => {
  const src = photo ?? PHOTO[kind]();
  const [failed, setFailed] = useState(false);
  return (
    <div style={{ position: 'relative', height, borderRadius: radius, overflow: 'hidden', background: '#156E73', ...style }}>
      {src && !failed ? (
        <img src={src} alt="" loading="lazy" onError={() => setFailed(true)}
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
      ) : (
        <svg viewBox="0 0 400 200" preserveAspectRatio="xMidYMid slice" style={{ width: '100%', height: '100%', display: 'block' }} aria-hidden>
          {kind === 'home' || kind === 'buildings' ? <House /> : kind === 'vehicle' ? <Vehicle /> : kind === 'gadget' ? <Gadget /> : <Geyser />}
        </svg>
      )}
      {children}
    </div>
  );
};

/** Round photo of a FIXA technician beside the main call-to-action (illustration if offline). */
export const Technician: React.FC<{ size?: number; style?: React.CSSProperties }> = ({ size = 96, style }) => {
  const [failed, setFailed] = useState(false);
  if (failed) return <TechnicianArt size={size} style={style} />;
  return (
    <img src={PHOTO.technician(size * 3)} alt="" onError={() => setFailed(true)}
      style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', border: '3px solid white', boxShadow: '0 4px 14px rgba(0,0,0,0.18)', ...style }} />
  );
};

const TechnicianArt: React.FC<{ size?: number; style?: React.CSSProperties }> = ({ size = 96, style }) => (
  <svg viewBox="0 0 100 110" width={size} height={size * 1.1} style={style} aria-hidden>
    <path d="M10 110 Q12 78 50 74 Q88 78 90 110Z" fill="#156E73" />
    <path d="M38 76 L50 92 L62 76" fill="#2AA8AE" />
    <text x="50" y="104" textAnchor="middle" fontFamily="Nunito, sans-serif" fontWeight="900" fontSize="10" fill="white">FIXA</text>
    <rect x="43" y="62" width="14" height="14" rx="5" fill="#7A4A2A" />
    <ellipse cx="50" cy="46" rx="20" ry="22" fill="#8B5530" />
    <ellipse cx="30" cy="48" rx="3.5" ry="5" fill="#7A4A2A" /><ellipse cx="70" cy="48" rx="3.5" ry="5" fill="#7A4A2A" />
    <path d="M28 38 Q30 18 50 17 Q70 18 72 38 Z" fill="#156E73" />
    <path d="M60 36 Q78 35 84 40 Q72 42 60 40Z" fill="#0F4E52" />
    <circle cx="50" cy="27" r="3" fill="#F5B800" />
    <circle cx="42" cy="46" r="2.2" fill="#1B1B1B" /><circle cx="58" cy="46" r="2.2" fill="#1B1B1B" />
    <path d="M40 41 Q42 39 45 41" stroke="#3A2414" strokeWidth="1.5" fill="none" /><path d="M55 41 Q58 39 60 41" stroke="#3A2414" strokeWidth="1.5" fill="none" />
    <path d="M40 54 Q50 64 60 54 Q50 59 40 54Z" fill="white" stroke="#3A2414" strokeWidth="1" />
  </svg>
);
