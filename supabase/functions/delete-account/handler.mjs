/**
 * Pure request handler for the delete-account Edge Function.
 * Kept runtime-agnostic so Node tests can invoke the exact same logic as Deno.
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
  'profiles',
]

export const USER_DATA_TABLES_TO_RESET = USER_TABLES_TO_DELETE.filter(
  (table) => table !== 'admin_users'
)

export function getCorsHeaders(origin) {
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

function jsonResponse(payload, status, corsHeaders) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })
}

export async function handleDeleteAccountRequest(req, { createClient, env, tables } = {}) {
  const origin = req.headers.get('Origin')
  const corsHeaders = getCorsHeaders(origin)

  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders })
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed' }, 405, corsHeaders)
  }

  try {
    const getEnv = (key) => (typeof env?.get === 'function' ? env.get(key) : env?.[key])
    const supabaseUrl = getEnv('SUPABASE_URL')
    const supabaseAnonKey = getEnv('SUPABASE_ANON_KEY')
    const supabaseServiceKey =
      getEnv('SUPABASE_SERVICE_ROLE_KEY') || getEnv('SUPABASE_SECRET_KEY')

    if (!supabaseUrl || !supabaseAnonKey || !supabaseServiceKey) {
      console.error('[delete-account] Missing required Supabase environment variables')
      return jsonResponse({ error: 'Server configuration error' }, 500, corsHeaders)
    }

    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return jsonResponse({ error: 'Unauthorized: Missing authorization header' }, 401, corsHeaders)
    }

    // 1. Resolve caller user from caller's JWT using client created with Anon key
    const authClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false },
    })

    const { data: { user }, error: userError } = await authClient.auth.getUser()
    if (userError || !user) {
      console.warn('[delete-account] Failed to authenticate caller from token')
      return jsonResponse({ error: 'Unauthorized: Invalid token' }, 401, corsHeaders)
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

    // 2. Initialize service role client for administrative checks & deletion
    const adminClient = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false },
    })

    // 3. For full account deletion, verify server-side that caller is NOT an admin BEFORE deleting anything
    if (mode !== 'data_only') {
      let adminRow = null
      let adminCheckError = null
      try {
        const res = await adminClient
          .from('admin_users')
          .select('user_id')
          .eq('user_id', userId)
          .maybeSingle()
        adminRow = res?.data ?? null
        adminCheckError = res?.error ?? null
      } catch (err) {
        adminCheckError = err
      }

      if (adminCheckError) {
        console.error('[delete-account] Failed to verify admin status before account deletion')
        return jsonResponse(
          { error: 'Unable to verify account deletion eligibility' },
          500,
          corsHeaders
        )
      }

      if (adminRow) {
        console.warn('[delete-account] Refused full account deletion for admin user')
        return jsonResponse(
          {
            error:
              'Admin accounts cannot be deleted here. You can still use "Delete my data" to reset your data.',
          },
          403,
          corsHeaders
        )
      }
    }

    const deleteTables = (tables?.deleteTables || USER_TABLES_TO_DELETE).filter(
      (table) => table !== 'admin_users'
    )
    const resetTables = (tables?.resetTables || USER_DATA_TABLES_TO_RESET).filter(
      (table) => table !== 'admin_users'
    )

    // 4. Explicitly delete user rows across user tables (never touching admin_users)
    const tablesToClean = mode === 'data_only' ? resetTables : deleteTables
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
      console.info('[delete-account] Successfully cleared user data while preserving account')
      return jsonResponse({ ok: true, mode: 'data_only' }, 200, corsHeaders)
    }

    // 5. Delete user from auth.users via admin API
    const { error: deleteUserError } = await adminClient.auth.admin.deleteUser(userId)
    if (deleteUserError) {
      console.error(`[delete-account] Failed to delete user from auth.users: ${deleteUserError.message}`)
      return jsonResponse({ error: 'Failed to complete account deletion' }, 500, corsHeaders)
    }

    console.info('[delete-account] Successfully deleted user account and related records')
    return jsonResponse({ ok: true }, 200, corsHeaders)
  } catch (err) {
    console.error('[delete-account] Unexpected exception during account deletion', err)
    return jsonResponse({ error: 'Internal server error' }, 500, corsHeaders)
  }
}
