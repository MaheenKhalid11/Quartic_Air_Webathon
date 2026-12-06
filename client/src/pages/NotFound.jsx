import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';

export default function NotFound() {
  const { t } = useTranslation();
  return (
    <main className="mx-auto max-w-2xl px-4 py-24 sm:px-6">
      <p className="font-mono text-sm text-ink-3">{t('notFound.code')}</p>
      <h1 className="mt-3 text-[40px]">{t('notFound.title')}</h1>
      <p className="mt-4 text-ink-2">{t('notFound.body')}</p>
      <Link to="/" className="btn btn-primary mt-8">
        {t('notFound.home')}
      </Link>
    </main>
  );
}
