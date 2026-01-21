import { Mail, Phone, Facebook, Instagram, Send, DollarSign } from 'lucide-react';

export function Footer() {
  const oficioLink = `${import.meta.env.BASE_URL}pdf/apresentacao.pdf`;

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
              <a
                href="https://www.facebook.com/comissao.aprovadospf25"
                className="hover:text-yellow-500 transition-colors"
                aria-label="Facebook"
              >
                <Facebook size={24} />
              </a>
              <a href="https://www.instagram.com/aprovados_pf25/" className="hover:text-yellow-500 transition-colors" aria-label="Instagram">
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
                  <a href="mailto:comissao.aprovadospf25@gmail.com" className="text-gray-400 hover:text-yellow-500 font-bold">
                    comissao.aprovadospf25@gmail.com
                  </a>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Phone size={20} className="mt-1 flex-shrink-0 text-yellow-500" />
                <div>
                  <a href="tel:27992571688" className="text-gray-400 hover:text-yellow-500 font-bold">
                    27-99257-1688
                  </a>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Send size={20} className="mt-1 flex-shrink-0 text-yellow-500" />
                <div>
                  <a
                    href="https://t.me/c/2828213220/1"
                    className="text-gray-400 hover:text-yellow-500 font-bold"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Telegram
                  </a>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Instagram size={20} className="mt-1 flex-shrink-0 text-yellow-500" />
                <div>
                  <a
                    href="https://www.instagram.com/aprovados_pf25/"
                    className="text-gray-400 hover:text-yellow-500 font-bold"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    @aprovados_pf25
                  </a>
                </div>
              </div>
              <div className="flex items-start gap-3">
              <Facebook size={20} className="mt-1 flex-shrink-0 text-yellow-500" />
              <div>
                <a
                  href="https://www.facebook.com/comissao.aprovadospf25"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-gray-400 font-bold hover:text-yellow-400 transition-colors"
                >
                  comissao.aprovadospf25
                </a>
              </div>
            </div>
              <div className="flex items-start gap-3">
                <DollarSign size={20} className="mt-1 flex-shrink-0 text-yellow-500" />
                <div>
                  <p className="text-gray-400 font-bold">Pix: tesouroaprovadospf@gmail.com</p>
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
                <a
                  href={oficioLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-gray-400 hover:text-yellow-500 transition-colors font-bold"
                >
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
