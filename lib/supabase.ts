// Guardar como: lib/supabase.ts
import { createClient } from '@supabase/supabase-js';

// Storage personalizado: respeta el checkbox "Recordarme".
// Si el usuario tildó "Recordarme" -> sesión en localStorage (persiste al cerrar el navegador).
// Si no lo tildó -> sesión en sessionStorage (se borra al cerrar la pestaña/navegador).
const rememberAwareStorage = {
  getItem: (key: string) => {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem(key) ?? sessionStorage.getItem(key);
  },
  setItem: (key: string, value: string) => {
    if (typeof window === 'undefined') return;
    const remember = localStorage.getItem('remember-me') === 'true';
    if (remember) {
      localStorage.setItem(key, value);
    } else {
      sessionStorage.setItem(key, value);
    }
  },
  removeItem: (key: string) => {
    if (typeof window === 'undefined') return;
    localStorage.removeItem(key);
    sessionStorage.removeItem(key);
  },
};

export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      storage: rememberAwareStorage,
    },
  }
);