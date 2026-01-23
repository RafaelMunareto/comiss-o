import { Menu, X } from 'lucide-react';
import { useState } from 'react';

export function Header() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const scrollToSection = (id: string) => {
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth' });
      setIsMenuOpen(false);
    }
  };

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
          <nav className="hidden md:flex gap-8">
            <button
              onClick={() => scrollToSection('sobre')}
              className="hover:text-yellow-500 transition-colors font-bold uppercase text-sm tracking-wide"
            >
              Sobre
            </button>
            <button
              onClick={() => scrollToSection('diretoria')}
              className="hover:text-yellow-500 transition-colors font-bold uppercase text-sm tracking-wide"
            >
              Diretoria
            </button>
            <button
              onClick={() => scrollToSection('aprovados')}
              className="hover:text-yellow-500 transition-colors font-bold uppercase text-sm tracking-wide"
            >
              Aprovados
            </button>
            <button
              onClick={() => scrollToSection('fases')}
              className="hover:text-yellow-500 transition-colors font-bold uppercase text-sm tracking-wide"
            >
              Fases
            </button>
            <button
              onClick={() => scrollToSection('noticias')}
              className="hover:text-yellow-500 transition-colors font-bold uppercase text-sm tracking-wide"
            >
              Notícias
            </button>
            <a
              href="/admin"
              className="hover:text-yellow-500 transition-colors font-bold uppercase text-sm tracking-wide"
            >
              Admin
            </a>
          </nav>

          {/* Mobile Menu Button */}
          <button
            className="md:hidden"
            onClick={() => setIsMenuOpen(!isMenuOpen)}
          >
            {isMenuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>

        {/* Mobile Navigation */}
        {isMenuOpen && (
          <nav className="md:hidden mt-4 flex flex-col gap-3 pb-4">
            <button
              onClick={() => scrollToSection('sobre')}
              className="text-left py-2 hover:text-yellow-500 transition-colors font-bold uppercase text-sm"
            >
              Sobre
            </button>
            <button
              onClick={() => scrollToSection('diretoria')}
              className="text-left py-2 hover:text-yellow-500 transition-colors font-bold uppercase text-sm"
            >
              Diretoria
            </button>
            <button
              onClick={() => scrollToSection('aprovados')}
              className="text-left py-2 hover:text-yellow-500 transition-colors font-bold uppercase text-sm"
            >
              Aprovados
            </button>
            <button
              onClick={() => scrollToSection('fases')}
              className="text-left py-2 hover:text-yellow-500 transition-colors font-bold uppercase text-sm"
            >
              Fases
            </button>
            <button
              onClick={() => scrollToSection('noticias')}
              className="text-left py-2 hover:text-yellow-500 transition-colors font-bold uppercase text-sm"
            >
              Notícias
            </button>
            <a
              href="/admin"
              className="text-left py-2 hover:text-yellow-500 transition-colors font-bold uppercase text-sm"
            >
              Admin
            </a>
          </nav>
        )}
      </div>
    </header>
  );
}
