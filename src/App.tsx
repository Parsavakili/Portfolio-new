import { Suspense, useEffect, useState } from 'react';
import { SilkHero } from './components/SilkHero';
import { lazyWithRetry } from './utils/lazyWithRetry';

const LazyPortfolioApp = lazyWithRetry(() =>
  import('./PortfolioApp').then((m) => ({ default: m.PortfolioApp }))
);

function isLegacyPortfolioRoute(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return (
    params.get('view') === 'portfolio' ||
    window.location.pathname === '/portfolio'
  );
}

export function App() {
  const [showLegacyPortfolio, setShowLegacyPortfolio] = useState<boolean>(
    isLegacyPortfolioRoute
  );

  useEffect(() => {
    const onPopState = () => {
      setShowLegacyPortfolio(isLegacyPortfolioRoute());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (showLegacyPortfolio) return;
    const root = document.documentElement;
    root.lang = 'en';
    root.dir = 'ltr';
    root.classList.add('dark');
    document.title = 'Nocturne — Direct the light, not the pixels';
    document.body.style.overflow = '';
  }, [showLegacyPortfolio]);

  if (!showLegacyPortfolio) {
    return <SilkHero />;
  }

  return (
    <Suspense fallback={null}>
      <LazyPortfolioApp />
    </Suspense>
  );
}

export default App;
