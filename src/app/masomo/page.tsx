import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import SubjectCatalog from "@/components/subject-catalog";
import { siteUrl } from "@/lib/site-url";

const title = "Masomo yetu | Kitukutu Technical Secondary School";
const description =
  "Masomo ya Elimu ya Jumla na Elimu ya Ufundi (Vocational) katika Amali Kitukutu — yaliyosomwa na uwezo unaojengwa kwa kila somo. Subjects, what is studied and skills developed.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: `${siteUrl}/masomo` },
  openGraph: {
    type: "website",
    locale: "sw_TZ",
    url: `${siteUrl}/masomo`,
    siteName: "Amali Kitukutu",
    title,
    description,
  },
};

export default function MasomoPage() {
  return (
    <div className="site-landing salamu-page subjects-page">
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
              <li><Link href="/#results">Angalia Matokeo</Link></li>
              <li><Link href="/login" className="login-btn">Staff Login</Link></li>
            </ul>
          </nav>
        </div>
      </header>

      <main className="salamu-main subjects-main">
        <div className="container subjects-intro">
          <h1>Masomo yetu / Our subjects</h1>
          <p>Bonyeza jina la somo kusoma maelezo yake. Tap a subject to read about it.</p>
          <SubjectCatalog variant="page" />
        </div>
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
