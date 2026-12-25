import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import ChristmasGreeting from "@/components/christmas-greeting";
import GreetingComments from "@/components/greeting-comments";
import WhatsAppShareButton from "@/components/whatsapp-share-button";
import { getGreetingSeasonYear, isGreetingSeasonActive } from "@/lib/greeting-season";
import { siteUrl } from "@/lib/site-url";

// Check the season on every request so the page switches on/off automatically.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const year = getGreetingSeasonYear();
  const shareTitle = `Krismasi Njema & Happy New Year ${year} | Uongozi wa Shule ya Amali Kitukutu`;
  const shareDescription = `Uongozi wa Shule ya Amali Kitukutu unawatakia wanafunzi, walimu, wafanyakazi na familia zote Krismasi njema, amani, upendo na kila la heri katika mwaka mpya wa ${year}.`;

  return {
    title: shareTitle,
    description: shareDescription,
    alternates: { canonical: `${siteUrl}/salamu` },
    openGraph: {
      type: "website",
      locale: "sw_TZ",
      url: `${siteUrl}/salamu`,
      siteName: "Amali Kitukutu",
      title: shareTitle,
      description: shareDescription,
      images: [
        {
          url: `${siteUrl}/salamu/opengraph-image`,
          width: 1200,
          height: 630,
          alt: `Salamu za Krismasi na Mwaka Mpya ${year} - Uongozi wa Shule ya Amali Kitukutu`,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: shareTitle,
      description: shareDescription,
      images: [`${siteUrl}/salamu/opengraph-image`],
    },
  };
}

export default function SalamuPage() {
  if (!isGreetingSeasonActive()) notFound();
  const year = getGreetingSeasonYear();

  return (
    <div className="site-landing salamu-page">
      <header className="site-header salamu-header">
        <div className="container header-flex">
          <div className="logo">
            <Link href="/" aria-label="Amali Kitukutu home">
              <Image src="/assets/logo.png" alt="Amali Kitukutu Logo" width={44} height={44} />
            </Link>
            <div className="logo-text">
              <strong>Amali Kitukutu</strong>
              <span>Kitukutu Technical Secondary School</span>
            </div>
          </div>
          <div className="salamu-header-right">
            <nav className="nav-desktop">
              <ul>
                <li><Link href="/masomo">Masomo / Subjects</Link></li>
                <li><Link href="/#results">Angalia Matokeo</Link></li>
                <li><Link href="/login" className="login-btn">Staff Login</Link></li>
              </ul>
            </nav>
            <Link href="/" className="salamu-home-btn" aria-label="Rudi nyumbani">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" width="16" height="16" aria-hidden="true">
                <path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5" />
              </svg>
              <span>Nyumbani</span>
            </Link>
          </div>
        </div>
      </header>

      <main className="salamu-main">
        <div className="container salamu-intro">
          <h1>Krismasi Njema &amp; Karibu {year}</h1>
        </div>

        <ChristmasGreeting variant="landing" year={year} />

        <div className="container salamu-actions">
          <WhatsAppShareButton year={year} />
        </div>

        <GreetingComments />
      </main>

      <footer className="footer salamu-footer">
        <div className="container salamu-footer-row">
          <span>Kitukutu, Iramba, Singida · info@amalikitukutu.unaux.com</span>
          <Link href="/">← Rudi kwenye tovuti kuu</Link>
        </div>
      </footer>
    </div>
  );
}
