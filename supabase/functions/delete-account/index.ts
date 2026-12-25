// @ts-nocheck
import { createClient } from 'jsr:@supabase/supabase-js@2'

/**
 * Tables containing user data that will be explicitly cleaned up
 * prior to removing the auth.users record.
 */
export const USER_TABLES_TO_DELETE = [
  'telegram_alert_actions',
  'dismissed_free_alerts',
  'alert_snoozes',
  'telegram_link_codes',
  'telegram_connections',
  'notification_settings',
  'sent_alerts',
  'saved_games',
  'admin_users',
  'profiles',
]

export const USER_DATA_TABLES_TO_RESET = USER_TABLES_TO_DELETE.filter(
  (table) => table !== 'admin_users'
)

function getCorsHeaders(origin: string | null) {
  const allowed = [
    'https://wishradar.vercel.app',
    'http://localhost:5173',
    'http://localhost:3000',
  ]
  const isAllowed = origin && allowed.includes(origin)
  return {
    'Access-Control-Allow-Origin': isAllowed ? origin : 'https://wishradar.vercel.app',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Max-Age': '86400',
  }
}

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin')
  const corsHeaders = getCorsHeaders(origin)

  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')
    const supabaseServiceKey =
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || Deno.env.get('SUPABASE_SECRET_KEY')

    if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceKey) {
      console.error('[delete-account] Missing required Supabase environment variables')
      return new Response(JSON.stringify({ error: 'Server configuration error' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Unauthorized: Missing authorization header' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // 1. Resolve caller user from caller's JWT using client created with Anon key
    const authClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false },
    })

    const { data: { user }, error: userError } = await authClient.auth.getUser()
    if (userError || !user) {
      console.warn('[delete-account] Failed to authenticate caller from token')
      return new Response(JSON.stringify({ error: 'Unauthorized: Invalid token' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    let mode = 'account'
    try {
      const body = await req.json()
      if (body?.mode === 'data_only') {
        mode = 'data_only'
      }
    } catch {
      // Empty or non-JSON body defaults to full account deletion
    }

    const userId = user.id
    console.info(`[delete-account] Executing ${mode} cleanup for authenticated user`)

    // 2. Initialize service role client for administrative deletion
    const adminClient = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false },
    })

    // 3. Explicitly delete user rows across all user tables (ensures cleanup even if FK cascade fails)
    const tablesToClean = mode === 'data_only' ? USER_DATA_TABLES_TO_RESET : USER_TABLES_TO_DELETE
    for (const table of tablesToClean) {
      const matchCol = table === 'profiles' ? 'id' : 'user_id'
      const { error: deleteTableError } = await adminClient
        .from(table)
        .delete()
        .eq(matchCol, userId)

      if (deleteTableError) {
        console.error(`[delete-account] Non-fatal error cleaning ${table}: ${deleteTableError.message}`)
      }
    }

    if (mode === 'data_only') {
      console.info(`[delete-account] Successfully cleared user data while preserving account`)
      return new Response(JSON.stringify({ ok: true, mode: 'data_only' }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    // 4. Delete user from auth.users via admin API
    const { error: deleteUserError } = await adminClient.auth.admin.deleteUser(userId)
    if (deleteUserError) {
      console.error(`[delete-account] Failed to delete user from auth.users: ${deleteUserError.message}`)
      return new Response(JSON.stringify({ error: 'Failed to complete account deletion' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    console.info(`[delete-account] Successfully deleted user account and related records`)
    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err) {
    console.error('[delete-account] Unexpected exception during account deletion', err)
    return new Response(JSON.stringify({ error: 'Internal server error' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
