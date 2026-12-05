export const PORTAL_CONFIG = {
  title: 'حركة الصادقون - مجموعة المركز',
  subtitle: 'البوابة الإلكترونية الرسمية',
  requestPrefix: 'SQ',
  googleAppsScriptUrl: '',
  demoMode: true,
  supabase: {
    url: '',
    publishableKey: '',
  },
} as const

export const isSupabaseConfigured = Boolean(
  PORTAL_CONFIG.supabase.url && PORTAL_CONFIG.supabase.publishableKey,
)
