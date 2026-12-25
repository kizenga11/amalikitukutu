"use client";

import { useId } from "react";
import { getGreetingSeasonYear } from "@/lib/greeting-season";

const BURSTS: Array<{ x: number; y: number; color: string; delay: number; r: number }> = [
  { x: 46, y: 38, color: "#f0cf86", delay: 0, r: 18 },
  { x: 274, y: 36, color: "#ff8a7a", delay: 0.9, r: 17 },
  { x: 160, y: 20, color: "#7ee0b0", delay: 1.8, r: 14 },
  { x: 292, y: 112, color: "#fff6d8", delay: 2.4, r: 11 },
  { x: 28, y: 110, color: "#f9a8d4", delay: 1.4, r: 10 },
];

const CONFETTI: Array<[number, number, string, number]> = [
  [22, 66, "#f0cf86", 0],
  [76, 18, "#ff8a7a", 0.6],
  [128, 34, "#fff6d8", 1.2],
  [198, 22, "#7ee0b0", 0.3],
  [240, 74, "#f9a8d4", 1.6],
  [298, 72, "#f0cf86", 0.9],
  [58, 128, "#7ee0b0", 1.9],
  [218, 132, "#ff8a7a", 0.4],
  [142, 138, "#f0cf86", 2.1],
];

function Firework({ x, y, color, delay, r }: { x: number; y: number; color: string; delay: number; r: number }) {
  const rays = Array.from({ length: 8 }, (_, i) => {
    const angle = (i * Math.PI) / 4;
    const x2 = x + Math.cos(angle) * r;
    const y2 = y + Math.sin(angle) * r;
    const dx = x + Math.cos(angle) * (r + 4);
    const dy = y + Math.sin(angle) * (r + 4);
    return (
      <g key={i}>
        <line x1={x + Math.cos(angle) * 4} y1={y + Math.sin(angle) * 4} x2={x2} y2={y2} stroke={color} strokeWidth="1.6" strokeLinecap="round" opacity=".85" />
        <circle cx={dx} cy={dy} r="1.6" fill={color} />
      </g>
    );
  });
  return (
    <g className="ny-firework" style={{ animationDelay: `${delay}s` }}>
      {rays}
      <circle cx={x} cy={y} r="2.2" fill="#fff6d8" />
    </g>
  );
}

function NewYearArt({ year }: { year: number }) {
  const uid = useId().replace(/:/g, "");
  const gold = `ny-gold-${uid}`;
  const glow = `ny-glow-${uid}`;

  return (
    <svg className="newyear-art" viewBox="0 0 320 150" role="img" aria-label={`Mpito kutoka mwaka ${year - 1} hadi ${year} ukizungukwa na fataki`}>
      <defs>
        <linearGradient id={gold} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fff2bd" />
          <stop offset="50%" stopColor="#f0cf86" />
          <stop offset="100%" stopColor="#d4a349" />
        </linearGradient>
        <filter id={glow} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="4" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {BURSTS.map((b, i) => (
        <Firework key={`burst-${i}`} {...b} />
      ))}
      {CONFETTI.map(([x, y, color, delay], i) => (
        <rect
          key={`conf-${i}`}
          x={x}
          y={y}
          width="3.2"
          height="3.2"
          rx="1"
          fill={color}
          className="ny-confetti"
          style={{ animationDelay: `${delay}s` }}
        />
      ))}

      {/* previous year fading out */}
      <g className="ny-year-old">
        <rect x="56" y="54" width="90" height="54" rx="13" fill="rgba(255,255,255,.06)" stroke="rgba(255,255,255,.2)" strokeWidth="1.2" />
        <text x="101" y="90" textAnchor="middle" className="ny-number ny-number--old">{year - 1}</text>
      </g>

      {/* Transition arrow */}
      <g className="ny-arrow">
        <path d="M152 81 H172" stroke="#f0cf86" strokeWidth="2.4" strokeLinecap="round" />
        <path d="m167 75 7 6-7 6" fill="none" stroke="#f0cf86" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      </g>

      {/* new year arriving */}
      <g className="ny-year-new">
        <rect x="184" y="48" width="102" height="64" rx="15" fill={`url(#${gold})`} filter={`url(#${glow})`} />
        <text x="235" y="91" textAnchor="middle" className="ny-number ny-number--new">{year}</text>
      </g>
    </svg>
  );
}

export default function NewYearGreeting({ year }: { year?: number }) {
  const targetYear = year ?? getGreetingSeasonYear();

  return (
    <section className="newyear-card" aria-label={`Happy New Year ${targetYear}`}>
      <div className="newyear-card-copy">
        <p className="christmas-greeting-eyebrow">
          <span className="cg-pill-dot" aria-hidden="true" />
          Happy New Year
        </p>
        <h2 className="newyear-card-title">Farewell {targetYear - 1}, Welcome {targetYear}</h2>
        <p className="newyear-card-body">
          With gratitude for the past and bright hope for the year ahead - wishing our entire
          school community peace, success and new opportunities in {targetYear}.
        </p>
        <p className="newyear-card-sign">- Leadership of Kitukutu Technical Secondary School</p>
      </div>
      <div className="newyear-card-art">
        <NewYearArt year={targetYear} />
      </div>
    </section>
  );
}
