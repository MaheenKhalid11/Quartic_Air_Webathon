import { Component } from 'react';
import { withTranslation } from 'react-i18next';

class ErrorBoundaryInner extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error(error, info);
  }

  render() {
    const { t, children } = this.props;
    if (!this.state.error) return children;
    return (
      <main className="mx-auto max-w-2xl px-4 py-24 sm:px-6">
        <p className="eyebrow">Error</p>
        <h1 className="mt-3 text-[40px]">{t('errorBoundary.title')}</h1>
        <p className="mt-4 text-ink-2">{t('errorBoundary.body')}</p>
        <div className="mt-8 flex gap-3">
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
            {t('errorBoundary.reload')}
          </button>
          <a className="btn btn-secondary" href="/">
            {t('notFound.home')}
          </a>
        </div>
      </main>
    );
  }
}

export default withTranslation()(ErrorBoundaryInner);
