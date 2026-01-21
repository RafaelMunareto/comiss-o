import { ImageWithFallback } from '@/app/components/figma/ImageWithFallback';
import { Shield } from 'lucide-react';

export function Hero() {
  return (
    <section className="relative h-[600px] bg-black overflow-hidden">
      <div className="absolute inset-0">
        <div className="absolute inset-0 bg-gradient-to-r from-black via-black/90 to-black/70 z-10" />
        <ImageWithFallback
          src="https://images.unsplash.com/photo-1670935575098-932434dfbce4?crop=entropy&cs=tinysrgb&fit=max&fm=jpg&ixid=M3w3Nzg4Nzd8MHwxfHNlYXJjaHwxfHxmZWRlcmFsJTIwYnVpbGRpbmclMjBkYXJrfGVufDF8fHx8MTc2ODk5OTk1OHww&ixlib=rb-4.1.0&q=80&w=1080&utm_source=figma&utm_medium=referral"
          alt="Federal building"
          className="w-full h-full object-cover opacity-40"
        />
      </div>
      
      <div className="relative z-20 container mx-auto px-4 h-full flex items-center">
        <div className="max-w-3xl">
          <div className="flex items-center gap-4 mb-6">
            <Shield className="w-16 h-16 text-yellow-500" strokeWidth={2} />
            <div className="h-16 w-1 bg-yellow-500" />
            <div>
              <p className="text-yellow-500 font-black text-sm uppercase tracking-widest mb-1">Comissão Oficial</p>
              <p className="text-white/80 text-sm uppercase tracking-wide">Representação dos Aprovados</p>
            </div>
          </div>
          
          <h2 className="text-5xl md:text-6xl font-black mb-6 text-white uppercase tracking-tight leading-tight">
            Polícia Federal
            <span className="block text-yellow-500">Comissão dos Aprovados</span>
          </h2>
          
          <div className="h-1 w-32 bg-yellow-500 mb-6" />
          
          <p className="text-xl md:text-2xl mb-4 text-gray-300 font-semibold">
            UNIDOS PELA NOMEAÇÃO E POSSE
          </p>
          <p className="text-lg text-gray-400 max-w-2xl">
            Representando os candidatos aprovados no concurso público da Polícia Federal. 
            Trabalhando incansavelmente para garantir a convocação dentro do prazo de validade.
          </p>
        </div>
      </div>

      {/* Bottom gradient */}
      <div className="absolute bottom-0 left-0 right-0 h-32 bg-gradient-to-t from-neutral-900 to-transparent z-20" />
    </section>
  );
}