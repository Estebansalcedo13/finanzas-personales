import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

if (!url || !key) {
  document.body.innerHTML =
    '<p style="padding:2rem;font-family:sans-serif">Falta configurar <code>.env</code> con VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY (mira .env.example).</p>'
  throw new Error('Faltan variables de entorno de Supabase')
}

export const supabase = createClient(url, key)
