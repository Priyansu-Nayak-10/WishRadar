// @ts-nocheck
import { createClient } from 'jsr:@supabase/supabase-js@2'
import {
  USER_TABLES_TO_DELETE as DEFAULT_USER_TABLES_TO_DELETE,
  USER_DATA_TABLES_TO_RESET as DEFAULT_USER_DATA_TABLES_TO_RESET,
  handleDeleteAccountRequest,
} from './handler.mjs'

/**
 * Tables containing user data that will be explicitly cleaned up
 * prior to removing the auth.users record (admin_users is never deleted here).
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

// mode === 'data_only' is handled inside handleDeleteAccountRequest and preserves admin_users.
Deno.serve((req) =>
  handleDeleteAccountRequest(req, {
    createClient,
    env: Deno.env,
    tables: {
      deleteTables: USER_TABLES_TO_DELETE.length
        ? USER_TABLES_TO_DELETE
        : DEFAULT_USER_TABLES_TO_DELETE,
      resetTables: USER_DATA_TABLES_TO_RESET.length
        ? USER_DATA_TABLES_TO_RESET
        : DEFAULT_USER_DATA_TABLES_TO_RESET,
    },
  })
)
