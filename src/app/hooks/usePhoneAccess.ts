import { useEffect, useState } from 'react';
import { hasValidAuthSession, persistAuthSession } from '@/app/utils/auth';

export function usePhoneAccess() {
  const [unlocked, setUnlocked] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // remove chaves antigas legadas
    localStorage.removeItem('phone_access_granted');
    localStorage.removeItem('phone_access_granted_v2');
    sessionStorage.removeItem('phone_access_session');

    const syncAuth = () => setUnlocked(hasValidAuthSession());
    syncAuth();
    window.addEventListener('focus', syncAuth);
    window.addEventListener('storage', syncAuth);
    return () => {
      window.removeEventListener('focus', syncAuth);
      window.removeEventListener('storage', syncAuth);
    };
  }, []);

  const unlock = () => {
    const secret = import.meta.env.VITE_ADMIN_KEY || 'pfadmin';
    if (password === secret) {
      persistAuthSession();
      setUnlocked(true);
      setError(null);
      setPassword('');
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
