export const PORTAL_CONFIG = {
  title: 'حركة الصادقون - مجموعة المركز',
  subtitle: 'البوابة الإلكترونية الرسمية',
  requestPrefix: 'SQ',
  googleAppsScriptUrl: '',
  demoMode: false,
  supabase: {
    url: 'https://zahnylphtewnbxtzbcwe.supabase.co',
    publishableKey: 'sb_publishable_3DYyJoKdDnwG6rmlUnee0A_QVKmuEyq',
  },
} as const

export const isSupabaseConfigured = Boolean(
  PORTAL_CONFIG.supabase.url && PORTAL_CONFIG.supabase.publishableKey,
)
