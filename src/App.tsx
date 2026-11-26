import { useCallback, useEffect, useState } from 'react';
import { AccessibilityDrawer } from './components/AccessibilityDrawer.tsx';
import { AuthProvider } from './context/AuthContext.tsx';
import { AdminPage } from './pages/AdminPage.tsx';
import { AuthPage } from './pages/AuthPage.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { HomePage } from './pages/HomePage.tsx';

function normalizePath(raw: string): string {
  const clean = raw.split('?')[0].replace(/\/+$/, '');
  return clean || '/';
}

function AppRouter() {
  const [path, setPath] = useState<string>(() =>
    normalizePath(window.location.pathname)
  );
  const [a11yOpen, setA11yOpen] = useState(false);

  useEffect(() => {
    const onPopState = () => {
      setPath(normalizePath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((nextPath: string) => {
    const normalized = normalizePath(nextPath);
    if (normalizePath(window.location.pathname) !== normalized) {
      window.history.pushState({}, '', normalized);
    }
    setPath(normalized);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  return (
    <>
      {path === '/login' ? (
        <AuthPage onNavigate={navigate} />
      ) : path === '/dashboard' ? (
        <DashboardPage
          onNavigate={navigate}
          onOpenAccessibility={() => setA11yOpen(true)}
        />
      ) : path === '/admin' ? (
        <AdminPage onNavigate={navigate} />
      ) : (
        <HomePage
          onNavigate={navigate}
          onOpenAccessibility={() => setA11yOpen(true)}
        />
      )}

      <AccessibilityDrawer
        open={a11yOpen}
        onClose={() => setA11yOpen(false)}
      />
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppRouter />
    </AuthProvider>
  );
}
