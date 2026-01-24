import { useEffect, useRef, useState } from 'react';

const LIFETIME_MS = 5 * 60 * 1000; // 5 minutos sem armazenar nada em storage

export function usePhoneAccess() {
  const [unlocked, setUnlocked] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    // remove chaves antigas para evitar desbloqueio por storage
    localStorage.removeItem('phone_access_granted');
    localStorage.removeItem('phone_access_granted_v2');
    sessionStorage.removeItem('phone_access_session');

    return () => {
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const unlock = () => {
    const secret = import.meta.env.VITE_ADMIN_KEY || 'pfadmin';
    if (password === secret) {
      setUnlocked(true);
      setError(null);
      setPassword('');
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
      }
      // expira em alguns minutos e não grava nada no navegador
      timerRef.current = window.setTimeout(() => {
        setUnlocked(false);
      }, LIFETIME_MS);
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
