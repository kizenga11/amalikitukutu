import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import ChristmasGreeting from "@/components/christmas-greeting";
import GreetingComments from "@/components/greeting-comments";
import WhatsAppShareButton from "@/components/whatsapp-share-button";
import { siteUrl } from "@/lib/site-url";

const shareTitle = "Krismasi Njema & Happy New Year 2027 | Uongozi wa Shule ya Amali Kitukutu";
const shareDescription =
  "Uongozi wa Shule ya Amali Kitukutu unawatakia wanafunzi, walimu, wafanyakazi na familia zote Krismasi njema, amani, upendo na kila la heri katika mwaka mpya wa 2027.";

export const metadata: Metadata = {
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
        alt: "Salamu za Krismasi na Mwaka Mpya 2027 – Uongozi wa Shule ya Amali Kitukutu",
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

export default function SalamuPage() {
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
          <nav className="nav-desktop">
            <ul>
              <li><Link href="/masomo">Masomo / Subjects</Link></li>
              <li><Link href="/#results">Angalia Matokeo</Link></li>
              <li><Link href="/login" className="login-btn">Staff Login</Link></li>
            </ul>
          </nav>
        </div>
      </header>

      <main className="salamu-main">
        <div className="container salamu-intro">
          <p className="salamu-kicker">Salamu kutoka kwa Uongozi wa Shule ya Amali Kitukutu</p>
          <h1>Krismasi Njema &amp; Karibu 2027</h1>
          <p>Kwa wanafunzi, walimu, wafanyakazi na familia zote za Shule ya Amali Kitukutu.</p>
        </div>

        <ChristmasGreeting variant="landing" />

        <div className="container salamu-actions">
          <WhatsAppShareButton />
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
