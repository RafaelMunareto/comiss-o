import { useEffect, useState } from 'react';
import { Header } from '@/app/components/Header';
import { Hero } from '@/app/components/Hero';
import { AboutSection } from '@/app/components/AboutSection';
import { BoardSection } from '@/app/components/BoardSection';
import { StateBoardSection } from '@/app/components/StateBoardSection';
import { ApprovedSection } from '@/app/components/ApprovedSection';
import { PhasesSection } from '@/app/components/PhasesSection';
import { NewsSection } from '@/app/components/NewsSection';
import { Footer } from '@/app/components/Footer';
import { AdminApprovedPage } from '@/app/components/AdminApprovedPage';

export default function App() {
  const [isAdminPage, setIsAdminPage] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onAdmin = window.location.pathname === '/admin';
    setIsAdminPage(onAdmin);
    if (onAdmin) {
      const saved = localStorage.getItem('admin_auth') === 'true';
      setIsAuthenticated(saved);
    }
  }, []);

  const handleLogin = () => {
    const secret = import.meta.env.VITE_ADMIN_KEY || 'pfadmin';
    if (password === secret) {
      localStorage.setItem('admin_auth', 'true');
      setIsAuthenticated(true);
      setError(null);
    } else {
      setError('Senha inválida.');
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('admin_auth');
    setIsAuthenticated(false);
    setPassword('');
    window.location.href = '/';
  };

  if (isAdminPage) {
    if (!isAuthenticated) {
      return (
        <div className="min-h-screen bg-neutral-950 text-white flex items-center justify-center px-4">
          <div className="w-full max-w-sm bg-neutral-900 border border-neutral-800 rounded-xl p-6 shadow-lg">
            <h1 className="text-xl font-black uppercase tracking-wide mb-4 text-center">Área Administrativa</h1>
            <label className="flex flex-col text-sm font-bold text-gray-300 mb-3">
              Senha
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 px-3 py-2 rounded bg-neutral-950 border border-neutral-800 text-white focus:border-yellow-500 focus:outline-none"
              />
            </label>
            {error && <p className="text-red-400 text-sm font-bold mb-3">{error}</p>}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => (window.location.href = '/')}
                className="flex-1 px-4 py-2 border border-neutral-700 text-white rounded-lg font-bold uppercase tracking-wide hover:border-yellow-500"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleLogin}
                className="flex-1 px-4 py-2 bg-gradient-to-r from-yellow-500 to-yellow-600 text-black rounded-lg font-black uppercase tracking-wide shadow hover:from-yellow-600 hover:to-yellow-700"
              >
                Entrar
              </button>
            </div>
          </div>
        </div>
      );
    }
    return <AdminApprovedPage onLogout={handleLogout} />;
  }

  return (
    <div className="min-h-screen bg-black">
      <Header />
      <Hero />
      <AboutSection />
      <BoardSection />
      <StateBoardSection />
      <ApprovedSection />
      <PhasesSection />
      <NewsSection />
      <Footer />
    </div>
  );
}
