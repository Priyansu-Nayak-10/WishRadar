import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  isDeletionConfirmed,
  getDeletionErrorMessage,
  getDataResetErrorMessage,
  REQUIRED_DELETION_TABLES,
} from '../accountDeletionHelpers.js'
import { SITE_INFO } from '../../data/siteInfo.js'

describe('accountDeletionHelpers & legal config', () => {
  it('correctly validates typed DELETE confirmation', () => {
    assert.equal(isDeletionConfirmed('DELETE'), true)
    assert.equal(isDeletionConfirmed('  DELETE  '), true)
    assert.equal(isDeletionConfirmed('delete'), false)
    assert.equal(isDeletionConfirmed('Delete'), false)
    assert.equal(isDeletionConfirmed(''), false)
    assert.equal(isDeletionConfirmed(null), false)
    assert.equal(isDeletionConfirmed(undefined), false)
  })

  it('includes contact email in fallback deletion failure message', () => {
    const errorMsg = getDeletionErrorMessage(new Error('Network error'))
    assert.ok(errorMsg.includes(SITE_INFO.contactEmail))
    assert.ok(errorMsg.includes('We could not delete your account automatically'))
  })

  it('verifies all expected user tables are listed for deletion', () => {
    const expected = [
      'telegram_link_codes',
      'telegram_connections',
      'notification_settings',
      'sent_alerts',
      'saved_games',
      'profiles',
    ]
    assert.deepEqual(REQUIRED_DELETION_TABLES, expected)
  })

  it('verifies SITE_INFO has non-empty required publisher details', () => {
    assert.ok(SITE_INFO.ownerName)
    assert.ok(SITE_INFO.contactEmail)
    assert.ok(SITE_INFO.governingCountry)
    assert.ok(SITE_INFO.lastUpdated)
  })

  it('includes contact email in fallback data reset failure message', () => {
    const errorMsg = getDataResetErrorMessage(new Error('Network error'))
    assert.ok(errorMsg.includes(SITE_INFO.contactEmail))
    assert.ok(errorMsg.includes('We could not delete your data automatically'))
  })

  it('verifies delete-account edge function includes alert_snoozes before profiles and supports data_only mode', async () => {
    const fs = await import('node:fs')
    const path = await import('node:path')
    const fnSrc = fs.readFileSync(
      path.join(process.cwd(), 'supabase/functions/delete-account/index.ts'),
      'utf8'
    )
    const snoozeIdx = fnSrc.indexOf("'alert_snoozes'")
    const profilesIdx = fnSrc.indexOf("'profiles'")
    assert.ok(snoozeIdx > -1, 'alert_snoozes must be in USER_TABLES_TO_DELETE')
    assert.ok(snoozeIdx < profilesIdx, 'alert_snoozes must be deleted before profiles')
    assert.ok(fnSrc.includes("mode === 'data_only'"), 'edge function must support data_only reset mode')
    assert.ok(fnSrc.includes('USER_DATA_TABLES_TO_RESET'), 'edge function must preserve admin_users on data reset')
  })
})
