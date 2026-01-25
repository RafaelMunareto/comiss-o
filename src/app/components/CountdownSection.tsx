import { useState, useEffect } from 'react';
import { Shield } from 'lucide-react';

export function CountdownSection() {
  const targetDate = new Date('2026-05-18T08:00:00');
  const startDate = new Date('2024-01-01T00:00:00'); // Data de início arbitrária para calcular progresso

  const [timeLeft, setTimeLeft] = useState({
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
  });

  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const calculateTimeLeft = () => {
      const now = new Date().getTime();
      const target = targetDate.getTime();
      const difference = target - now;

      if (difference > 0) {
        const days = Math.floor(difference / (1000 * 60 * 60 * 24));
        const hours = Math.floor((difference % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const minutes = Math.floor((difference % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((difference % (1000 * 60)) / 1000);

        setTimeLeft({ days, hours, minutes, seconds });

        // Calcular progresso
        const totalTime = target - startDate.getTime();
        const elapsed = now - startDate.getTime();
        const progressPercent = Math.min((elapsed / totalTime) * 100, 100);
        setProgress(progressPercent);
      } else {
        setTimeLeft({ days: 0, hours: 0, minutes: 0, seconds: 0 });
        setProgress(100);
      }
    };

    calculateTimeLeft();
    const timer = setInterval(calculateTimeLeft, 1000);

    return () => clearInterval(timer);
  }, []);

  return (
    <div className="mt-8">
      <div className="relative border border-yellow-600 rounded-lg bg-gradient-to-br from-slate-800 to-slate-900 p-4 md:p-5 shadow-xl">
        {/* Corner decorations */}
        <div className="absolute top-0 left-0 w-2 h-2 border-t-2 border-l-2 border-yellow-600 rounded-tl-lg"></div>
        <div className="absolute top-0 right-0 w-2 h-2 border-t-2 border-r-2 border-yellow-600 rounded-tr-lg"></div>
        <div className="absolute bottom-0 left-0 w-2 h-2 border-b-2 border-l-2 border-yellow-600 rounded-bl-lg"></div>
        <div className="absolute bottom-0 right-0 w-2 h-2 border-b-2 border-r-2 border-yellow-600 rounded-br-lg"></div>

        <div className="flex flex-col md:flex-row items-center gap-4">
          {/* Left side - Badge and info */}
          <div className="flex items-center gap-3 flex-shrink-0">
            <div className="relative">
              <div className="w-12 h-12 bg-gradient-to-br from-yellow-500 to-yellow-700 rounded-full flex items-center justify-center shadow-lg">
                <Shield className="w-7 h-7 text-slate-900" strokeWidth={2.5} />
              </div>
              <div className="absolute inset-0 rounded-full border-2 border-yellow-600"></div>
            </div>
            <div>
              <h3 className="text-lg md:text-xl font-black text-white tracking-tight">
                T2 - DPF, PCF, ECF E PPF
              </h3>
              <p className="text-gray-300 text-xs md:text-sm">
                Curso de Formação Profissional
              </p>
            </div>
          </div>

          {/* Middle - Countdown */}
          <div className="flex-1 w-full">
            <div className="grid grid-cols-4 gap-2">
              <div className="bg-slate-950/50 border border-slate-700 rounded-lg p-2 text-center">
                <div className="text-2xl md:text-3xl font-black text-yellow-500">
                  {timeLeft.days}
                </div>
                <div className="text-gray-400 text-xs font-semibold uppercase">
                  Dias
                </div>
              </div>
              <div className="bg-slate-950/50 border border-slate-700 rounded-lg p-2 text-center">
                <div className="text-2xl md:text-3xl font-black text-yellow-500">
                  {timeLeft.hours}
                </div>
                <div className="text-gray-400 text-xs font-semibold uppercase">
                  Horas
                </div>
              </div>
              <div className="bg-slate-950/50 border border-slate-700 rounded-lg p-2 text-center">
                <div className="text-2xl md:text-3xl font-black text-yellow-500">
                  {timeLeft.minutes}
                </div>
                <div className="text-gray-400 text-xs font-semibold uppercase">
                  Min.
                </div>
              </div>
              <div className="bg-slate-950/50 border border-slate-700 rounded-lg p-2 text-center">
                <div className="text-2xl md:text-3xl font-black text-yellow-500">
                  {timeLeft.seconds}
                </div>
                <div className="text-gray-400 text-xs font-semibold uppercase">
                  Seg.
                </div>
              </div>
            </div>
          </div>

          {/* Right side - Date and progress */}
          <div className="flex flex-col items-center md:items-end gap-2 flex-shrink-0">
            <div className="bg-yellow-600 text-black px-3 py-1 rounded-full font-bold text-xs whitespace-nowrap">
              18 Mai 2026 - 08:00h
            </div>
            <div className="w-32">
              <div className="w-full h-1.5 bg-slate-950 rounded-full overflow-hidden border border-slate-700">
                <div
                  className="h-full bg-gradient-to-r from-yellow-500 to-yellow-600 transition-all duration-1000 ease-out rounded-full"
                  style={{ width: `${progress}%` }}
                ></div>
              </div>
              <p className="text-gray-400 text-xs text-center mt-1">
                {progress.toFixed(2)}%
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}