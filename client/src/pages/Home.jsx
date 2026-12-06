import { useTranslation } from 'react-i18next';

export default function Home() {
  const { t } = useTranslation();
  return (
    <main className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
      <p className="eyebrow">{t('home.eyebrow')}</p>
      <h1 className="mt-4 max-w-3xl text-[40px] sm:text-[56px]">{t('home.title')}</h1>
      <p className="mt-6 max-w-2xl text-lg text-ink-2">{t('home.body')}</p>
      <p className="rule mt-12 max-w-2xl pt-4 text-sm text-ink-3">{t('home.disclaimer')}</p>
    </main>
  );
}
