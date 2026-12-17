/**
 * Canonical helper for Telegram bot username resolution and URL generation.
 * Strips leading '@' if present in the environment variable.
 */
export const DEFAULT_BOT_USERNAME = 'WishRadar_bot'

/**
 * Returns the sanitized bot username (without leading '@').
 * Defaults to 'WishRadar_bot' if unset or blank.
 */
export function getTelegramBotUsername(customEnvValue) {
  const envVal =
    typeof customEnvValue !== 'undefined'
      ? customEnvValue
      : (import.meta.env?.VITE_TELEGRAM_BOT_USERNAME ??
         import.meta.env?.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME ??
         (typeof process !== 'undefined' ? process.env?.TELEGRAM_BOT_USERNAME : undefined))

  if (typeof envVal !== 'string') {
    return DEFAULT_BOT_USERNAME
  }

  const trimmed = envVal.trim().replace(/^@+/, '')
  return trimmed || DEFAULT_BOT_USERNAME
}

/**
 * Builds the canonical Telegram bot URL.
 * If startParam is provided, generates a deep-link (https://t.me/<bot>?start=<code>).
 */
export function botUrl(startParam = '', customEnvValue) {
  const username = getTelegramBotUsername(customEnvValue)
  if (!startParam || typeof startParam !== 'string' || !startParam.trim()) {
    return `https://t.me/${username}`
  }
  return `https://t.me/${username}?start=${encodeURIComponent(startParam.trim())}`
}
