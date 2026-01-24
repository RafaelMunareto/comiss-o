import { useEffect, useState } from 'react';

const STORAGE_KEY = 'phone_access_session';

function isUnlocked() {
  if (typeof window === 'undefined') return false;
  return sessionStorage.getItem(STORAGE_KEY) === 'true';
}

export function usePhoneAccess() {
  const [unlocked, setUnlocked] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const clearLegacy = () => {
      // limpamos chaves antigas para evitar desbloqueio automático
      localStorage.removeItem('phone_access_granted');
      localStorage.removeItem('phone_access_granted_v2');
    };

    const update = () => setUnlocked(isUnlocked());
    clearLegacy();
    update();

    const handleStorage = () => update();
    window.addEventListener('storage', handleStorage);
    window.addEventListener('phone_access_unlocked', handleStorage as EventListener);

    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener('phone_access_unlocked', handleStorage as EventListener);
    };
  }, []);

  const unlock = () => {
    const secret = import.meta.env.VITE_ADMIN_KEY || 'pfadmin';
    if (password === secret) {
      sessionStorage.setItem(STORAGE_KEY, 'true');
      setUnlocked(true);
      setError(null);
      setPassword('');
      window.dispatchEvent(new Event('phone_access_unlocked'));
    } else {
      setError('Senha inválida.');
    }
  };

  return {
    unlocked,
    password,
    setPassword,
    unlock,
    error,
  };
}
