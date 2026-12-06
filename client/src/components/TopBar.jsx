import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, List, SignOut, X } from '@phosphor-icons/react';
import { useAuth, homeFor } from '../lib/auth.jsx';
import { api } from '../lib/api.js';
import { fmtDate } from '../lib/format.js';

function Notifications() {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const qc = useQueryClient();
  const nav = useNavigate();
  const { i18n } = useTranslation();
  const { data } = useQuery({ queryKey: ['notifications'], queryFn: () => api('/notifications'), refetchInterval: 15_000 });
  const readAll = useMutation({ mutationFn: () => api('/notifications/read-all', { method: 'PATCH' }), onSuccess: () => qc.invalidateQueries({ queryKey: ['notifications'] }) });

  useEffect(() => {
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const unread = data?.unread || 0;
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        className="btn btn-ghost relative min-h-10 px-2.5"
        onClick={() => setOpen((o) => !o)}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
      >
        <Bell size={20} />
        {unread > 0 && (
          <span className="absolute -top-0.5 end-0.5 min-w-[18px] rounded-full bg-risk-high px-1 font-mono text-[11px] leading-[18px] text-white">{unread}</span>
        )}
      </button>
      {open && (
        <div className="absolute end-0 z-50 mt-2 w-[min(360px,calc(100vw-32px))] rounded-[10px] border border-line bg-surface">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="font-medium">{i18n.language === 'ur' ? 'اطلاعات' : 'Notifications'}</p>
            <button type="button" className="text-sm text-accent disabled:text-ink-3" disabled={!unread || readAll.isPending} onClick={() => readAll.mutate()}>
              {i18n.language === 'ur' ? 'سب پڑھ لیا' : 'Mark all read'}
            </button>
          </div>
          <ul className="max-h-[360px] overflow-auto">
            {(data?.items || []).length === 0 && <li className="px-4 py-6 text-sm text-ink-3">{i18n.language === 'ur' ? 'کوئی اطلاع نہیں' : 'No notifications yet.'}</li>}
            {(data?.items || []).map((n) => (
              <li key={n._id} className="border-b border-line last:border-0">
                <button
                  type="button"
                  className={`block w-full px-4 py-3 text-start hover:bg-paper ${n.read ? '' : 'bg-[rgba(31,95,74,0.05)]'}`}
                  onClick={() => {
                    setOpen(false);
                    api(`/notifications/${n._id}/read`, { method: 'PATCH' }).then(() => qc.invalidateQueries({ queryKey: ['notifications'] }));
                    if (n.link) nav(n.link);
                  }}
                >
                  <p className={`text-sm ${n.read ? 'text-ink-2' : 'font-semibold text-ink'}`}>{n.title}</p>
                  <p className="text-sm text-ink-2">{n.body}</p>
                  <p className="mt-1 font-mono text-xs text-ink-3">{fmtDate(n.createdAt, i18n.language, true)}</p>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function TopBar() {
  const { t, i18n } = useTranslation();
  const { user, signOut } = useAuth();
  const nav = useNavigate();
  const [menu, setMenu] = useState(false);
  const next = i18n.language === 'ur' ? 'en' : 'ur';

  const links = [
    { to: '/#how', label: t('nav.how', 'How it works') },
    { to: '/doctors', label: t('nav.findDoctor', 'Find a doctor') },
    { to: '/doctor/signin', label: t('nav.forDoctors', 'For doctors'), hide: !!user },
  ].filter((l) => !l.hide);

  const switchLang = () => {
    i18n.changeLanguage(next);
    if (user) api('/users/me', { method: 'PATCH', body: { language: next } }).catch(() => {});
  };

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-paper/95 print:hidden">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-6">
        <Link to={user ? homeFor(user) : '/'} className="font-serif text-[22px] font-semibold text-ink no-underline">
          {t('brand')}
        </Link>
        <nav className="hidden flex-1 items-center gap-1 md:flex" aria-label="Main">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} className="rounded-[6px] px-3 py-2 text-sm text-ink-2 no-underline hover:text-ink">
              {l.label}
            </NavLink>
          ))}
        </nav>
        <div className="ms-auto flex items-center gap-1">
          <button type="button" className="btn btn-ghost min-h-10 px-3 text-sm" onClick={switchLang} aria-label={t('nav.languageLabel')} lang={next}>
            {t('nav.language')}
          </button>
          {user && <Notifications />}
          {user ? (
            <>
              <Link to={homeFor(user)} className="hidden rounded-[6px] px-3 py-2 text-sm text-ink-2 no-underline hover:text-ink sm:block">
                {user.name.split(' ')[0]}
              </Link>
              <button
                type="button"
                className="btn btn-ghost min-h-10 px-2.5"
                aria-label={t('nav.signOut', 'Sign out')}
                title={t('nav.signOut', 'Sign out')}
                onClick={() => {
                  signOut();
                  nav('/');
                }}
              >
                <SignOut size={20} />
              </button>
            </>
          ) : (
            <Link to="/signin" className="hidden rounded-[6px] px-3 py-2 text-sm text-ink-2 no-underline hover:text-ink sm:block">
              {t('nav.signIn', 'Sign in')}
            </Link>
          )}
          {(!user || user.role === 'patient') && (
            <Link to="/scan/new" className="btn btn-primary hidden min-h-10 sm:inline-flex">
              {t('nav.check', 'Check an X-ray')}
            </Link>
          )}
          <button type="button" className="btn btn-ghost min-h-10 px-2.5 md:hidden" aria-label="Menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
            {menu ? <X size={20} /> : <List size={20} />}
          </button>
        </div>
      </div>
      {menu && (
        <nav className="border-t border-line px-4 py-3 md:hidden" aria-label="Mobile">
          {[...links, ...(user ? [] : [{ to: '/signin', label: t('nav.signIn', 'Sign in') }]), ...(!user || user.role === 'patient' ? [{ to: '/scan/new', label: t('nav.check', 'Check an X-ray') }] : [])].map((l) => (
            <Link key={l.to} to={l.to} onClick={() => setMenu(false)} className="block py-2.5 text-ink no-underline">
              {l.label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}
