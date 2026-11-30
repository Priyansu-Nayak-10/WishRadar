# delete-account Supabase Edge Function

Deletes an authenticated user's account and all associated profile, saved games, Telegram connections, and notification data.

## Security Constraints
- **Caller Authentication:** Only accepts requests bearing a valid user JWT in the `Authorization: Bearer <token>` header.
- **No Body Overrides:** Never accepts a `user_id` from the request body or parameters. Deletes strictly the caller resolved by `auth.getUser()`.
- **JWT Verification:** Edge Function JWT verification must remain **ON**.
- **Dual Cleanup:** Explicitly purges all user rows from `telegram_link_codes`, `telegram_connections`, `notification_settings`, `sent_alerts`, `saved_games`, and `profiles`, followed by administrative deletion from `auth.users` via `adminClient.auth.admin.deleteUser(userId)`.

## Deployment Instructions

Ensure the Supabase CLI is authenticated (`supabase login`) and linked to your project (`supabase link --project-ref <your-project-id>`).

Run the deployment command:
```bash
supabase functions deploy delete-account --no-verify-jwt=false
```

*(Note: JWT verification is enabled by default. Do not deploy with `--no-verify-jwt`.)*

## Required Environment Variables
The following environment variables are automatically populated by Supabase runtime:
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
