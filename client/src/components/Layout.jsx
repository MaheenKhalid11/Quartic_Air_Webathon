import { Link, Outlet, ScrollRestoration } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import TopBar from './TopBar.jsx';

export function Footer() {
  const { t } = useTranslation();
  return (
    <footer className="border-t border-line print:hidden">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-ink-2 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p className="font-serif text-lg text-ink">{t('brand')}</p>
        <nav className="flex flex-wrap gap-x-6 gap-y-2" aria-label="Footer">
          <Link to="/about-model" className="text-ink-2 no-underline hover:text-ink">{t('footer.model', 'About the model')}</Link>
          <Link to="/privacy" className="text-ink-2 no-underline hover:text-ink">{t('footer.privacy', 'Privacy')}</Link>
          <Link to="/terms" className="text-ink-2 no-underline hover:text-ink">{t('footer.terms', 'Terms')}</Link>
          <a href="mailto:contact@seenascan.pk" className="text-ink-2 no-underline hover:text-ink">{t('footer.contact', 'Contact')}</a>
        </nav>
      </div>
    </footer>
  );
}

export default function Layout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar />
      <div className="flex-1">
        <Outlet />
      </div>
      <Footer />
      <ScrollRestoration />
    </div>
  );
}
