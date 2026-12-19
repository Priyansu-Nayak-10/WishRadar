# Telegram link webhook

Deploy this Edge Function from the Supabase Dashboard or Supabase CLI.

Required function secrets:

- `TELEGRAM_BOT_TOKEN`: private BotFather token for `@WishRadar_bot` (main bot)
- `TELEGRAM_WEBHOOK_SECRET`: random secret sent by Telegram for the main bot webhook
- `TELEGRAM_DEV_BOT_TOKEN`: private BotFather token for `@WishRadar_Dev_bot` (admin dev bot)
- `TELEGRAM_DEV_WEBHOOK_SECRET`: random secret sent by Telegram for the dev bot webhook
- `ADMIN_TELEGRAM_CHAT_ID`: owner Telegram chat ID allowed to interact with the dev bot

Supabase provides `SUPABASE_URL` and a server key to Edge Functions. Do not place the service/secret key or bot tokens in Vite variables or source files.
