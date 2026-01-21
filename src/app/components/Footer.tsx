import { Mail, Phone, MapPin, Facebook, Instagram, Twitter } from 'lucide-react';

export function Footer() {
  return (
    <footer className="bg-black text-white py-12 border-t-2 border-yellow-600">
      <div className="container mx-auto px-4">
        <div className="grid md:grid-cols-3 gap-8 mb-8">
          {/* Sobre */}
          <div>
            <h3 className="text-xl font-black uppercase tracking-wide mb-4 text-yellow-500">Comissão dos Aprovados PF</h3>
            <p className="text-gray-400 mb-4">
              Representando e defendendo os interesses de todos os candidatos aprovados no concurso da Polícia Federal.
            </p>
            <div className="flex gap-4">
              <a href="#" className="hover:text-yellow-500 transition-colors">
                <Facebook size={24} />
              </a>
              <a href="#" className="hover:text-yellow-500 transition-colors">
                <Instagram size={24} />
              </a>
              {/* <a href="#" className="hover:text-yellow-500 transition-colors">
                <Twitter size={24} />
              </a> */}
            </div>
          </div>

          {/* Contato */}
          <div>
            <h3 className="text-xl font-black uppercase tracking-wide mb-4 text-yellow-500">Contato</h3>
            <div className="space-y-3">
              <div className="flex items-start gap-3">
                <Mail size={20} className="mt-1 flex-shrink-0 text-yellow-500" />
                <div>
                  <p className="text-gray-400">contato@comissaoaprovadospf.com.br</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Phone size={20} className="mt-1 flex-shrink-0 text-yellow-500" />
                <div>
                  <p className="text-gray-400">(61) 3456-7890</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <MapPin size={20} className="mt-1 flex-shrink-0 text-yellow-500" />
                <div>
                  <p className="text-gray-400">
                    Brasília - DF
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Links Úteis */}
          <div>
            <h3 className="text-xl font-black uppercase tracking-wide mb-4 text-yellow-500">Links Úteis</h3>
            <ul className="space-y-2">
              <li>
                <a href="https://www.gov.br/pf" target="_blank" rel="noopener noreferrer" className="text-gray-400 hover:text-yellow-500 transition-colors font-bold">
                  Site Oficial da Polícia Federal
                </a>
              </li>
              <li>
                <a href="https://www.gov.br/mj" target="_blank" rel="noopener noreferrer" className="text-gray-400 hover:text-yellow-500 transition-colors font-bold">
                  Ministério da Justiça
                </a>
              </li>
              <li>
                <a href="#" className="text-gray-400 hover:text-yellow-500 transition-colors font-bold">
                  Oficio Comissão
                </a>
              </li>
              {/* <li>
                <a href="#" className="text-gray-400 hover:text-yellow-500 transition-colors font-bold">
                  FAQ - Perguntas Frequentes
                </a>
              </li> */}
            </ul>
          </div>
        </div>

        <div className="border-t border-neutral-800 pt-8 text-center text-gray-500">
          <p className="font-bold">&copy; 2026 Comissão dos Aprovados da Polícia Federal. Todos os direitos reservados.</p>
        </div>
      </div>
    </footer>
  );
}