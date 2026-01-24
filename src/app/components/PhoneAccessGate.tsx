import { Lock } from 'lucide-react';

type PhoneAccessGateProps = {
  title: string;
  description: string;
  password: string;
  onPasswordChange: (value: string) => void;
  onUnlock: () => void;
  error?: string | null;
};

export function PhoneAccessGate({
  title,
  description,
  password,
  onPasswordChange,
  onUnlock,
  error,
}: PhoneAccessGateProps) {
  return (
    <div className="max-w-xl mx-auto bg-neutral-900 border border-neutral-800 rounded-xl p-6 text-center shadow-lg shadow-yellow-500/5">
      <div className="mx-auto mb-4 w-12 h-12 rounded-full bg-yellow-500/10 border border-yellow-500/40 flex items-center justify-center text-yellow-500">
        <Lock size={22} />
      </div>
      <h3 className="text-lg font-black text-white uppercase tracking-wide mb-2">{title}</h3>
      <p className="text-gray-400 text-sm mb-4">{description}</p>

      <div className="flex flex-col gap-2">
        <input
          type="password"
          value={password}
          onChange={(e) => onPasswordChange(e.target.value)}
          className="px-3 py-2 rounded bg-neutral-950 border border-neutral-800 text-white focus:border-yellow-500 focus:outline-none"
          placeholder="Digite a senha"
        />
        {error && <p className="text-red-400 text-xs font-bold">{error}</p>}
        <button
          type="button"
          onClick={onUnlock}
          className="px-4 py-2 bg-gradient-to-r from-yellow-500 to-yellow-600 text-black rounded-lg font-black uppercase tracking-wide hover:from-yellow-600 hover:to-yellow-700 transition-all"
        >
          Liberar telefones
        </button>
      </div>
    </div>
  );
}
