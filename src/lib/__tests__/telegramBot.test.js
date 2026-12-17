import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_BOT_USERNAME,
  getTelegramBotUsername,
  botUrl,
} from '../telegramBot.js'

describe('telegramBot helper', () => {
  it('returns WishRadar_bot by default when env var is undefined, null, or empty', () => {
    assert.equal(getTelegramBotUsername(undefined), DEFAULT_BOT_USERNAME)
    assert.equal(getTelegramBotUsername(null), DEFAULT_BOT_USERNAME)
    assert.equal(getTelegramBotUsername(''), DEFAULT_BOT_USERNAME)
    assert.equal(getTelegramBotUsername('   '), DEFAULT_BOT_USERNAME)
    assert.equal(DEFAULT_BOT_USERNAME, 'WishRadar_bot')
  })

  it('accepts a custom username and trims whitespace', () => {
    assert.equal(getTelegramBotUsername('MyCoolBot'), 'MyCoolBot')
    assert.equal(getTelegramBotUsername('  MyCoolBot  '), 'MyCoolBot')
  })

  it('strips leading @ if present in the env value', () => {
    assert.equal(getTelegramBotUsername('@WishRadar_bot'), 'WishRadar_bot')
    assert.equal(getTelegramBotUsername('@@CustomBot'), 'CustomBot')
    assert.equal(getTelegramBotUsername('  @TrimmedBot  '), 'TrimmedBot')
  })

  it('builds the canonical bot URL without start param', () => {
    assert.equal(botUrl('', 'WishRadar_bot'), 'https://t.me/WishRadar_bot')
    assert.equal(botUrl(undefined, 'WishRadar_bot'), 'https://t.me/WishRadar_bot')
    assert.equal(botUrl(null, '@WishRadar_bot'), 'https://t.me/WishRadar_bot')
  })

  it('builds the deep-link bot URL with encoded start param', () => {
    assert.equal(
      botUrl('link1234'),
      'https://t.me/WishRadar_bot?start=link1234'
    )
    assert.equal(
      botUrl('link1234', 'WishRadar_bot'),
      'https://t.me/WishRadar_bot?start=link1234'
    )
    assert.equal(
      botUrl('code with spaces', '@WishRadar_bot'),
      'https://t.me/WishRadar_bot?start=code%20with%20spaces'
    )
  })

  it('routes admin users to the dev bot username and defaults to WishRadar_Dev_bot', () => {
    assert.equal(getTelegramBotUsername(undefined, { isAdmin: true }), 'WishRadar_Dev_bot')
    assert.equal(getTelegramBotUsername('', { isAdmin: true }), 'WishRadar_Dev_bot')
    assert.equal(
      botUrl('ABCD', undefined, { isAdmin: true }),
      'https://t.me/WishRadar_Dev_bot?start=ABCD'
    )
    assert.equal(
      botUrl('ABCD', '@Custom_Dev_bot', { isAdmin: true }),
      'https://t.me/Custom_Dev_bot?start=ABCD'
    )
  })
})
