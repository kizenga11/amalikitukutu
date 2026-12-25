import { notFound } from "next/navigation";
import { ImageResponse } from "next/og";
import { getGreetingSeasonYear, isGreetingSeasonActive } from "@/lib/greeting-season";

export const alt = "Salamu za Krismasi na Mwaka Mpya - Amali Kitukutu";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const dynamic = "force-dynamic";

const LIGHTS: Array<[number, number, string]> = [
  [92, 103, "#ffd166"],
  [120, 110, "#ff7b6b"],
  [148, 103, "#7ee0b0"],
  [72, 153, "#fff5c9"],
  [108, 164, "#ffd166"],
  [144, 161, "#f9a8d4"],
  [68, 211, "#7ee0b0"],
  [112, 219, "#ffd166"],
  [156, 216, "#ff7b6b"],
  [186, 207, "#fff5c9"],
];

export default function OpengraphImage() {
  if (!isGreetingSeasonActive()) notFound();
  const year = getGreetingSeasonYear();

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "60px 72px",
          color: "#ffffff",
          background:
            "radial-gradient(circle at 80% 40%, rgba(240,207,134,0.22), transparent 55%), linear-gradient(120deg, #0b2419 0%, #143b2b 55%, #1e5c42 100%)",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", width: 720 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              padding: "10px 22px",
              borderRadius: 40,
              border: "1px solid rgba(240,207,134,0.55)",
              color: "#f0cf86",
              fontSize: 16,
              fontWeight: 600,
              letterSpacing: 1.6,
            }}
          >
            UONGOZI WA SHULE YA AMALI KITUKUTU
          </div>
          <div style={{ display: "flex", fontSize: 70, fontWeight: 700, lineHeight: 1.08, marginTop: 28 }}>
            Krismasi Njema
          </div>
          <div style={{ display: "flex", fontSize: 24, color: "rgba(255,255,255,0.82)", marginTop: 14 }}>
            kutoka kwa Uongozi wa Shule ya Amali Kitukutu
          </div>
          <div style={{ display: "flex", alignItems: "center", marginTop: 38 }}>
            <div style={{ display: "flex", fontSize: 44, color: "rgba(255,255,255,0.55)" }}>{year - 1}</div>
            <div style={{ display: "flex", fontSize: 44, color: "#f0cf86", marginLeft: 20, marginRight: 20 }}>→</div>
            <div
              style={{
                display: "flex",
                fontSize: 48,
                fontWeight: 700,
                color: "#f0cf86",
                padding: "6px 22px",
                borderRadius: 16,
                border: "2px solid #f0cf86",
              }}
            >
              {year}
            </div>
          </div>
          <div style={{ display: "flex", fontSize: 22, color: "rgba(255,255,255,0.68)", marginTop: 30 }}>
            Tunawapenda · Tunawatakia kila la heri
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 330, height: 390 }}>
          <svg width="320" height="360" viewBox="0 0 240 270">
            <circle cx="120" cy="130" r="102" fill="rgba(240,207,134,0.18)" />
            <rect x="108" y="208" width="24" height="36" rx="5" fill="#6b421e" />
            <path d="M120 96 L206 210 Q120 226 34 210 Z" fill="#1d7049" />
            <path d="M120 62 L180 158 Q120 172 60 158 Z" fill="#27905e" />
            <path d="M120 30 L158 106 Q120 118 82 106 Z" fill="#1d7049" />
            <g fill="none" stroke="#e9c576" strokeWidth="1.8" opacity="0.9">
              <path d="M86 100 Q120 116 154 100" />
              <path d="M65 150 Q120 170 175 150" />
              <path d="M40 202 Q120 224 200 202" />
            </g>
            <circle cx="107" cy="73" r="5" fill="#e85d5d" />
            <circle cx="93" cy="128" r="6" fill="#f6d48a" />
            <circle cx="147" cy="125" r="5.5" fill="#e85d5d" />
            <circle cx="72" cy="180" r="6.5" fill="#e85d5d" />
            <circle cx="151" cy="183" r="6" fill="#63d5b3" />
            {LIGHTS.map(([x, y, color]) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r="3.6" fill={color} />
            ))}
            <polygon
              points="120,8 123.5,17.1 133.3,17.7 125.7,23.9 128.2,33.3 120,28 111.8,33.3 114.3,23.9 106.7,17.7 116.5,17.1"
              fill="#f0cf86"
            />
            <rect x="52" y="224" width="28" height="24" rx="3" fill="#c94242" />
            <rect x="63" y="224" width="6" height="24" fill="#f0cf86" />
            <rect x="158" y="228" width="25" height="20" rx="3" fill="#f0cf86" />
            <rect x="168" y="228" width="5" height="20" fill="#174634" />
          </svg>
        </div>
      </div>
    ),
    size,
  );
}
