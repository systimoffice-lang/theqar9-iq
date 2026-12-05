import { createClient } from '@supabase/supabase-js'
import { PORTAL_CONFIG, isSupabaseConfigured } from '../config/portal.config'

export const supabase = isSupabaseConfigured
  ? createClient(PORTAL_CONFIG.supabase.url, PORTAL_CONFIG.supabase.publishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : null
