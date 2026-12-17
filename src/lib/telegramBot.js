/**
 * Canonical helper for Telegram bot username resolution and URL generation.
 * Strips leading '@' if present in the environment variable.
 */
export const DEFAULT_BOT_USERNAME = 'WishRadar_bot'
export const DEFAULT_DEV_BOT_USERNAME = 'WishRadar_Dev_bot'

/**
 * Returns the sanitized bot username (without leading '@').
 * Defaults to 'WishRadar_bot' (or 'WishRadar_Dev_bot' for admins) if unset or blank.
 */
export function getTelegramBotUsername(customEnvValue, { isAdmin = false } = {}) {
  const fallback = isAdmin ? DEFAULT_DEV_BOT_USERNAME : DEFAULT_BOT_USERNAME
  const envVal =
    typeof customEnvValue !== 'undefined'
      ? customEnvValue
      : isAdmin
        ? import.meta.env?.VITE_TELEGRAM_DEV_BOT_USERNAME
        : import.meta.env?.VITE_TELEGRAM_BOT_USERNAME

  if (typeof envVal !== 'string') {
    return fallback
  }

  const trimmed = envVal.trim().replace(/^@+/, '')
  return trimmed || fallback
}

/**
 * Builds the canonical Telegram bot URL.
 * If startParam is provided, generates a deep-link (https://t.me/<bot>?start=<code>).
 */
export function botUrl(startParam = '', customEnvValue, options) {
  const username = getTelegramBotUsername(customEnvValue, options)
  if (!startParam || typeof startParam !== 'string' || !startParam.trim()) {
    return `https://t.me/${username}`
  }
  return `https://t.me/${username}?start=${encodeURIComponent(startParam.trim())}`
}
