/**
 * Safe dev-only Telegram test alert script.
 * Usage: npm run test:telegram (reads .env.local via node --env-file=.env.local)
 */

const EXPECTED_DEV_BOT = 'WishRadar_Dev_bot'

async function main() {
  const token = String(
    process.env.TELEGRAM_DEV_BOT_TOKEN || process.env.TELEGRAM_BOT_TOKEN || ''
  ).trim()
  const chatId = String(process.env.TEST_CHAT_ID || '').trim()

  if (!token) {
    console.error('Missing TELEGRAM_DEV_BOT_TOKEN / TELEGRAM_BOT_TOKEN in environment.')
    process.exit(1)
  }
  if (!chatId) {
    console.error('Missing TEST_CHAT_ID in environment.')
    process.exit(1)
  }

  const baseUrl = `https://api.telegram.org/bot${token}`

  // Safety check: refuse to send if token does not belong to WishRadar_Dev_bot
  const meRes = await fetch(`${baseUrl}/getMe`)
  const meData = await meRes.json().catch(() => ({}))
  if (!meRes.ok || !meData.ok) {
    console.error(meData?.description || `getMe failed (${meRes.status})`)
    process.exit(1)
  }

  const actualUsername = meData.result?.username || ''
  if (actualUsername !== EXPECTED_DEV_BOT) {
    console.error('Refusing to send: this is not the dev bot.')
    process.exit(1)
  }

  const text = [
    '<b>🔥 FREE NOW (TEST)</b>',
    '',
    '<b>Resident Evil 4</b>',
    'Store: Steam · Worth ₹1,999',
    '<i>TEST ALERT: Resident Evil 4 is FREE right now!</i>',
  ].join('\n')

  const sendRes = await fetch(`${baseUrl}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      reply_markup: {
        inline_keyboard: [
          [
            { text: 'I claimed it', callback_data: 'test_claimed' },
            { text: 'Not interested', callback_data: 'test_not_interested' },
          ],
        ],
      },
    }),
  })

  const sendData = await sendRes.json().catch(() => ({}))
  if (!sendRes.ok || !sendData.ok) {
    console.error(sendData?.description || `sendMessage failed (${sendRes.status})`)
    process.exit(1)
  }

  console.log('ok')
}

// Only run when invoked directly (not when auto-discovered by `node --test`)
if (!process.env.NODE_TEST_CONTEXT) {
  main().catch((err) => {
    console.error(err?.message || 'Unexpected error')
    process.exit(1)
  })
}
