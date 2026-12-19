import { Menu, X } from 'lucide-react';
import { useState } from 'react';

type Page = 'lotacao' | 'home' | 'classificacao' | 'simulador' | 'admin';

interface HeaderProps {
  currentPage: Page;
  isAuthenticated?: boolean;
  onLogout?: () => void;
}

export function Header({ currentPage, isAuthenticated = false, onLogout }: HeaderProps) {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const scrollToSectionWhenAvailable = (id: string, attempt = 0) => {
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth' });
      setIsMenuOpen(false);
      return;
    }
    if (attempt >= 60) return;
    window.requestAnimationFrame(() => {
      scrollToSectionWhenAvailable(id, attempt + 1);
    });
  };

  const scrollToSection = (id: string) => {
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth' });
      setIsMenuOpen(false);
    }
  };

  const handleNav = (path: string, scrollTop = true) => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
      window.dispatchEvent(new PopStateEvent('popstate'));
    }
    if (scrollTop) {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }
    setIsMenuOpen(false);
  };

  const goHomeOrScroll = (section: string) => {
    if (currentPage === 'home') {
      scrollToSection(section);
    } else {
      if (window.location.pathname !== '/') {
        window.history.pushState({}, '', `/#${section}`);
        window.dispatchEvent(new PopStateEvent('popstate'));
      } else {
        window.history.replaceState({}, '', `/#${section}`);
      }
      scrollToSectionWhenAvailable(section);
      setIsMenuOpen(false);
    }
  };

  const linkClasses = (target: Page | 'home') =>
    `hover:text-yellow-500 transition-colors font-bold uppercase text-sm tracking-wide ${
      currentPage === target ? 'text-yellow-500' : ''
    }`;

  return (
    <header className="bg-black text-white sticky top-0 z-50 shadow-xl border-b border-yellow-600">
      <div className="container mx-auto px-4 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-14 h-14 bg-gradient-to-br from-yellow-500 to-yellow-600 rounded-full flex items-center justify-center border-2 border-yellow-400 shadow-lg">
              <span className="text-black text-2xl font-black">PF</span>
            </div>
            <div>
              <h1 className="text-xl font-black tracking-tight uppercase">Comissão dos Aprovados</h1>
              <p className="text-xs text-yellow-500 font-bold uppercase tracking-wider">Polícia Federal</p>
            </div>
          </div>

          {/* Desktop Navigation */}
          <nav className="hidden xl:flex items-center gap-5">
            <button onClick={() => goHomeOrScroll('sobre')} className={linkClasses('home')}>
              Sobre
            </button>
            <button onClick={() => goHomeOrScroll('diretoria')} className={linkClasses('home')}>
              Diretoria
            </button>
            <button onClick={() => goHomeOrScroll('aprovados')} className={linkClasses('home')}>
              Aprovados
            </button>
            <button onClick={() => goHomeOrScroll('fases')} className={linkClasses('home')}>
              Fases
            </button>
            <button onClick={() => goHomeOrScroll('noticias')} className={linkClasses('home')}>
              Notícias
            </button>
            <button onClick={() => handleNav('/classificacao')} className={linkClasses('classificacao')}>
              Classificação
            </button>
            <button onClick={() => handleNav('/simulador')} className={linkClasses('simulador')}>
              Simulador
            </button>
            <button onClick={() => handleNav('/lotacao')} className={linkClasses('lotacao')}>
              Lotação
            </button>
            <button onClick={() => handleNav('/admin')} className={linkClasses('admin')}>
              Admin
            </button>
            {isAuthenticated && onLogout && (
              <button
                onClick={onLogout}
                className="px-3 py-1 border border-yellow-600 rounded text-sm font-bold uppercase hover:bg-yellow-500 hover:text-black transition-colors"
              >
                Sair
              </button>
            )}
          </nav>

          {/* Mobile Menu Button */}
          <button
            className="xl:hidden"
            aria-expanded={isMenuOpen}
            aria-label="Menu de navegação"
            onClick={() => setIsMenuOpen(!isMenuOpen)}
          >
            {isMenuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>

        {/* Mobile Navigation */}
        {isMenuOpen && (
          <nav className="xl:hidden mt-4 flex flex-col gap-3 pb-4">
            <button
              onClick={() => goHomeOrScroll('sobre')}
              className="text-left py-2 hover:text-yellow-500 transition-colors font-bold uppercase text-sm"
            >
              Sobre
            </button>
            <button
              onClick={() => goHomeOrScroll('diretoria')}
              className="text-left py-2 hover:text-yellow-500 transition-colors font-bold uppercase text-sm"
            >
              Diretoria
            </button>
            <button
              onClick={() => goHomeOrScroll('aprovados')}
              className="text-left py-2 hover:text-yellow-500 transition-colors font-bold uppercase text-sm"
            >
              Aprovados
            </button>
            <button
              onClick={() => goHomeOrScroll('fases')}
              className="text-left py-2 hover:text-yellow-500 transition-colors font-bold uppercase text-sm"
            >
              Fases
            </button>
            <button
              onClick={() => goHomeOrScroll('noticias')}
              className="text-left py-2 hover:text-yellow-500 transition-colors font-bold uppercase text-sm"
            >
              Notícias
            </button>
            <button
              onClick={() => handleNav('/classificacao')}
              className="text-left py-2 hover:text-yellow-500 transition-colors font-bold uppercase text-sm"
            >
              Classificação
            </button>
            <button
              onClick={() => handleNav('/simulador')}
              className="text-left py-2 hover:text-yellow-500 transition-colors font-bold uppercase text-sm"
            >
              Simulador
            </button>
            <button
              onClick={() => handleNav('/lotacao')}
              className="text-left py-2 hover:text-yellow-500 transition-colors font-bold uppercase text-sm"
            >
              Lotação
            </button>
            <button
              onClick={() => handleNav('/admin')}
              className="text-left py-2 hover:text-yellow-500 transition-colors font-bold uppercase text-sm"
            >
              Admin
            </button>
            {isAuthenticated && onLogout && (
              <button
                onClick={() => {
                  onLogout();
                  setIsMenuOpen(false);
                }}
                className="text-left py-2 hover:text-yellow-500 transition-colors font-bold uppercase text-sm"
              >
                Sair
              </button>
            )}
          </nav>
        )}
      </div>
    </header>
  );
}
