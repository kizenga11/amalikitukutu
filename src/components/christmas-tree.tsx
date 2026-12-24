"use client";

import { useId } from "react";

const LIGHT_COLORS = ["#ffd166", "#ff7b6b", "#7ee0b0", "#fff5c9", "#f9a8d4"];

const LIGHTS: Array<[number, number]> = [
  [92, 103],
  [106, 109],
  [120, 111],
  [134, 109],
  [148, 103],
  [72, 153],
  [90, 161],
  [108, 165],
  [126, 165],
  [144, 161],
  [162, 153],
  [48, 204],
  [68, 211],
  [90, 216],
  [112, 219],
  [134, 219],
  [156, 216],
  [178, 211],
  [196, 204],
];

const ORNAMENTS: Array<{ x: number; y: number; r: number; color: string }> = [
  { x: 107, y: 73, r: 5, color: "#e85d5d" },
  { x: 134, y: 82, r: 4.5, color: "#f6d48a" },
  { x: 93, y: 128, r: 6, color: "#f6d48a" },
  { x: 147, y: 125, r: 5.5, color: "#e85d5d" },
  { x: 120, y: 141, r: 5, color: "#63d5b3" },
  { x: 72, y: 180, r: 6.5, color: "#e85d5d" },
  { x: 110, y: 191, r: 5, color: "#f6d48a" },
  { x: 151, y: 183, r: 6, color: "#63d5b3" },
  { x: 178, y: 193, r: 5.5, color: "#f6d48a" },
];

const SPARKLES: Array<[number, number, number]> = [
  [28, 62, 2],
  [212, 74, 2.4],
  [40, 148, 1.8],
  [206, 162, 2],
  [24, 218, 1.6],
  [218, 222, 2.2],
  [80, 40, 1.6],
  [168, 48, 2],
];

export default function ChristmasTree() {
  const uid = useId().replace(/:/g, "");
  const treeGrad = `tree-${uid}`;
  const treeGradLight = `tree-light-${uid}`;
  const goldGrad = `gold-${uid}`;
  const trunkGrad = `trunk-${uid}`;
  const haloGrad = `halo-${uid}`;
  const glow = `glow-${uid}`;
  const starGlow = `star-glow-${uid}`;

  return (
    <svg
      className="christmas-tree"
      viewBox="0 0 240 270"
      role="img"
      aria-label="Mti wa Krismasi uliorembwa na taa zinazowaka"
    >
      <defs>
        <linearGradient id={treeGrad} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#3fae73" />
          <stop offset="55%" stopColor="#1d7049" />
          <stop offset="100%" stopColor="#0d3d29" />
        </linearGradient>
        <linearGradient id={treeGradLight} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#55c489" />
          <stop offset="60%" stopColor="#25845a" />
          <stop offset="100%" stopColor="#124d34" />
        </linearGradient>
        <linearGradient id={goldGrad} x1="0" y1="0" x2="0.8" y2="1">
          <stop offset="0%" stopColor="#fff3c4" />
          <stop offset="50%" stopColor="#e9c576" />
          <stop offset="100%" stopColor="#c4933b" />
        </linearGradient>
        <linearGradient id={trunkGrad} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#8b5a2b" />
          <stop offset="100%" stopColor="#563416" />
        </linearGradient>
        <radialGradient id={haloGrad}>
          <stop offset="0%" stopColor="#ffd98a" stopOpacity="0.32" />
          <stop offset="60%" stopColor="#e9c576" stopOpacity="0.1" />
          <stop offset="100%" stopColor="#e9c576" stopOpacity="0" />
        </radialGradient>
        <filter id={glow} x="-120%" y="-120%" width="340%" height="340%">
          <feGaussianBlur stdDeviation="2.6" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <filter id={starGlow} x="-80%" y="-80%" width="260%" height="260%">
          <feGaussianBlur stdDeviation="4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <circle cx="120" cy="130" r="106" fill={`url(#${haloGrad})`} className="cg-halo" />

      {/* Sparkling snow around the tree */}
      {SPARKLES.map(([x, y, r], i) => (
        <circle
          key={`spark-${i}`}
          cx={x}
          cy={y}
          r={r}
          fill="#fff6d8"
          className="cg-sparkle"
          style={{ animationDelay: `${i * 0.35}s` }}
        />
      ))}

      {/* Ground shadow */}
      <ellipse cx="120" cy="251" rx="84" ry="8" fill="rgba(0, 0, 0, .28)" />

      {/* Trunk */}
      <rect x="108" y="208" width="24" height="36" rx="5" fill={`url(#${trunkGrad})`} />

      {/* Tree tiers, bottom to top */}
      <path d="M120 96 L206 210 Q120 226 34 210 Z" fill={`url(#${treeGrad})`} />
      <path d="M120 62 L180 158 Q120 172 60 158 Z" fill={`url(#${treeGradLight})`} />
      <path d="M120 30 L158 106 Q120 118 82 106 Z" fill={`url(#${treeGrad})`} />

      {/* Garlands */}
      <g fill="none" stroke={`url(#${goldGrad})`} strokeWidth="1.8" strokeLinecap="round" opacity=".85">
        <path d="M86 100 Q120 116 154 100" />
        <path d="M65 150 Q120 170 175 150" />
        <path d="M40 202 Q120 224 200 202" />
      </g>

      {/* Ornaments */}
      {ORNAMENTS.map((o, i) => (
        <g key={`orn-${i}`} className="cg-ornament" style={{ animationDelay: `${i * 0.28}s` }}>
          <rect x={o.x - 2} y={o.y - o.r - 3} width="4" height="3" rx="1" fill="#e9c576" />
          <circle cx={o.x} cy={o.y} r={o.r} fill={o.color} />
          <circle cx={o.x - o.r * 0.32} cy={o.y - o.r * 0.34} r={Math.max(1.2, o.r * 0.24)} fill="#fff" opacity=".65" />
        </g>
      ))}

      {/* Twinkling string lights */}
      {LIGHTS.map(([x, y], i) => (
        <circle
          key={`light-${i}`}
          cx={x}
          cy={y}
          r="3.2"
          fill={LIGHT_COLORS[i % LIGHT_COLORS.length]}
          filter={`url(#${glow})`}
          className="cg-light"
          style={{ animationDelay: `${(i % 7) * 0.21}s` }}
        />
      ))}

      {/* Star topper */}
      <polygon
        points="120,8 123.5,17.1 133.3,17.7 125.7,23.9 128.2,33.3 120,28 111.8,33.3 114.3,23.9 106.7,17.7 116.5,17.1"
        fill={`url(#${goldGrad})`}
        filter={`url(#${starGlow})`}
        className="cg-star"
      />

      {/* Wrapped gifts at the base */}
      <g>
        <rect x="52" y="224" width="28" height="24" rx="3" fill="#c94242" />
        <rect x="63" y="224" width="6" height="24" fill={`url(#${goldGrad})`} />
        <rect x="52" y="233" width="28" height="4" fill={`url(#${goldGrad})`} />
        <circle cx="63" cy="222" r="3.2" fill="#f4d58d" />
        <circle cx="69" cy="222" r="3.2" fill="#f4d58d" />

        <rect x="126" y="232" width="19" height="16" rx="3" fill="#2e9c7a" />
        <rect x="133.5" y="232" width="4" height="16" fill={`url(#${goldGrad})`} />
        <rect x="126" y="238" width="19" height="3" fill={`url(#${goldGrad})`} />

        <rect x="158" y="228" width="25" height="20" rx="3" fill={`url(#${goldGrad})`} />
        <rect x="168" y="228" width="5" height="20" fill="#174634" />
        <rect x="158" y="235" width="25" height="4" fill="#174634" />
      </g>
    </svg>
  );
}
