import { SITE_INFO } from '../data/siteInfo.js'

/**
 * Expected tables containing user-specific data to be purged upon account deletion.
 */
export const REQUIRED_DELETION_TABLES = [
  'telegram_link_codes',
  'telegram_connections',
  'notification_settings',
  'sent_alerts',
  'saved_games',
  'profiles',
]

/**
 * Pure validator for confirmation word check.
 * User must explicitly enter "DELETE" to activate destructive confirmation.
 */
export function isDeletionConfirmed(input) {
  if (typeof input !== 'string') return false
  return input.trim() === 'DELETE'
}

/**
 * Error message formatter when automated self-serve account deletion fails.
 */
export function getDeletionErrorMessage(_err) {
  return `We could not delete your account automatically. Please email ${SITE_INFO.contactEmail} and we will do it for you.`
}

/**
 * Error message formatter when self-serve data reset fails.
 */
export function getDataResetErrorMessage(_err) {
  return `We could not delete your data automatically. Please email ${SITE_INFO.contactEmail} and we will help you reset it.`
}
