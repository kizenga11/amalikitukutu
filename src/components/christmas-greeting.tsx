import ChristmasTree from "@/components/christmas-tree";
import NewYearGreeting from "@/components/new-year-greeting";

const GREETING = {
  eyebrow: "Salamu za Krismasi · Merry Christmas",
  landingTitle: "Krismasi Njema kutoka kwa Uongozi wa Shule ya Amali Kitukutu",
  landingBody:
    "Uongozi wa Shule ya Amali Kitukutu unawatakia wanafunzi, walimu, wafanyakazi na familia zote Krismasi njema iliyojaa amani, furaha na baraka. Tunawapenda na tunawatakia kila la heri katika mwaka mpya — mafanikio ya kimasomo, afya njema na ustawi wa pamoja.",
  english:
    "The leadership of Amali Kitukutu Technical Secondary School wishes our entire school community a blessed Christmas, love, and every success in the year ahead.",
  authTitle: "Krismasi Njema kutoka kwa Uongozi wa Shule ya Amali Kitukutu",
  authBody:
    "Tunawapenda na tunawatakia kila la heri, amani na mafanikio mema kwa wewe na familia yako.",
  signature: "Uongozi wa Shule ya Amali Kitukutu · Kitukutu, Iramba, Singida",
};

export default function ChristmasGreeting({
  variant = "landing",
}: {
  variant?: "landing" | "auth";
}) {
  const isAuth = variant === "auth";
  const Heading = isAuth ? "h3" : "h2";

  const inner = (
    <aside
      className={`christmas-greeting christmas-greeting--${variant}`}
      aria-label="Salamu za Krismasi kutoka kwa Uongozi wa Shule ya Amali Kitukutu"
    >
      <div className="christmas-greeting-copy">
        <p className="christmas-greeting-eyebrow">
          <span className="cg-pill-dot" aria-hidden="true" />
          {GREETING.eyebrow}
        </p>
        <Heading className="christmas-greeting-title">
          {isAuth ? GREETING.authTitle : GREETING.landingTitle}
        </Heading>
        <p className="christmas-greeting-body">
          {isAuth ? GREETING.authBody : GREETING.landingBody}
        </p>
        {!isAuth ? <p className="christmas-greeting-en">{GREETING.english}</p> : null}
        <p className="christmas-greeting-sign">
          — {isAuth ? "Uongozi wa Shule ya Amali Kitukutu" : GREETING.signature}
        </p>
        {isAuth ? (
          <p className="christmas-greeting-year">
            <span className="cg-year-old">2026</span>
            <span className="cg-year-arrow" aria-hidden="true">→</span>
            <span className="cg-year-new">2027</span>
            <span className="cg-year-label"> · Happy New Year</span>
          </p>
        ) : null}
      </div>
      <div className={`christmas-greeting-art${isAuth ? " christmas-greeting-art--mini" : ""}`}>
        <ChristmasTree />
      </div>
    </aside>
  );

  if (isAuth) return inner;
  return (
    <section className="christmas-section">
      {inner}
      <NewYearGreeting />
    </section>
  );
}
