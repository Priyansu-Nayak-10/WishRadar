export function verifyWebhookSecret(providedSecret, expectedSecret) {
  return Boolean(expectedSecret && providedSecret && providedSecret === expectedSecret)
}

export function resolveBotFromSecret(providedSecret, { mainSecret, devSecret } = {}) {
  if (!providedSecret) return null
  if (mainSecret && providedSecret === mainSecret) return 'main'
  if (devSecret && providedSecret === devSecret) return 'dev'
  return null
}

export function getUpdateChatId(update) {
  return (
    update?.message?.chat?.id ??
    update?.message?.from?.id ??
    update?.callback_query?.message?.chat?.id ??
    update?.callback_query?.from?.id ??
    null
  )
}

export function isAllowedDevUpdate(update, adminChatId) {
  const expected = typeof adminChatId === 'string' ? adminChatId.trim() : String(adminChatId ?? '').trim()
  if (!expected) return false
  const chatId = getUpdateChatId(update)
  if (chatId == null) return false
  return String(chatId) === expected
}

export function parseAlertCallbackData(data) {
  if (typeof data !== 'string') return null
  const match = data.match(/^(c|n):([A-Za-z0-9_-]{16,48})$/)
  if (!match) return null
  return {
    action: match[1] === 'c' ? 'claim' : 'dismiss',
    token: match[2],
  }
}

export async function handleCallbackQuery({
  callbackQuery,
  consumeAction,
  telegram,
  bot = 'main',
}) {
  const callbackQueryId = callbackQuery?.id
  const chatId = callbackQuery?.message?.chat?.id ?? callbackQuery?.from?.id
  const messageId = callbackQuery?.message?.message_id
  const hasCaption = typeof callbackQuery?.message?.caption === 'string'
  const originalText = callbackQuery?.message?.caption ?? callbackQuery?.message?.text ?? ''
  const parsed = parseAlertCallbackData(callbackQuery?.data)

  const safeAnswer = async (text) => {
    if (!callbackQueryId) return
    await telegram('answerCallbackQuery', {
      callback_query_id: callbackQueryId,
      ...(text ? { text } : {}),
    }).catch(() => {})
  }

  if (!parsed || chatId == null) {
    await safeAnswer('This button is no longer valid.')
    return { handled: true, status: 'invalid_data' }
  }

  const outcome = await consumeAction({
    token: parsed.token,
    chatId: String(chatId),
    bot,
  })

  if (!outcome || outcome.status === 'wrong_chat') {
    await safeAnswer('')
    return { handled: true, status: 'wrong_chat' }
  }

  if (outcome.status === 'unknown' || outcome.status === 'expired') {
    await safeAnswer('This button has expired or is no longer valid.')
    return { handled: true, status: outcome.status }
  }

  if (outcome.status === 'already_used') {
    await safeAnswer('Already updated.')
    if (messageId != null) {
      await telegram('editMessageReplyMarkup', {
        chat_id: chatId,
        message_id: messageId,
        reply_markup: { inline_keyboard: [] },
      }).catch(() => {})
    }
    return { handled: true, status: 'already_used' }
  }

  const isClaim = outcome.action === 'claim'
  const answerText = isClaim ? 'Added to your Library' : "Got it, won't remind you again"
  const statusLine = isClaim
    ? 'Claimed - added to your Library'
    : 'Not interested - reminders stopped for this offer'

  await safeAnswer(answerText)

  if (messageId != null) {
    const limit = hasCaption ? 1024 : 4096
    const suffix = `\n\n${statusLine}`
    const maxBase = Math.max(0, limit - suffix.length)
    const baseText = originalText.length > maxBase ? `${originalText.slice(0, Math.max(0, maxBase - 1))}…` : originalText
    const updatedText = `${baseText}${suffix}`

    if (hasCaption) {
      await telegram('editMessageCaption', {
        chat_id: chatId,
        message_id: messageId,
        caption: updatedText,
        reply_markup: { inline_keyboard: [] },
      }).catch(() => {})
    } else {
      await telegram('editMessageText', {
        chat_id: chatId,
        message_id: messageId,
        text: updatedText,
        reply_markup: { inline_keyboard: [] },
      }).catch(() => {})
    }
  }

  return { handled: true, status: 'ok', action: outcome.action }
}

export async function processWebhookUpdate({
  providedSecret,
  expectedSecret,
  mainSecret,
  devSecret,
  adminChatId,
  update,
  consumeAction,
  handleMessage,
  telegram,
}) {
  const bot = resolveBotFromSecret(providedSecret, {
    mainSecret: mainSecret ?? expectedSecret,
    devSecret,
  })
  if (!bot) {
    return { status: 401, body: 'Unauthorized' }
  }

  if (bot === 'dev' && !isAllowedDevUpdate(update, adminChatId)) {
    return { status: 200, body: 'OK' }
  }

  if (update?.callback_query) {
    await handleCallbackQuery({
      callbackQuery: update.callback_query,
      consumeAction,
      telegram,
      bot,
    })
    return { status: 200, body: 'OK' }
  }

  if (handleMessage) {
    await handleMessage(update, { bot })
  }
  return { status: 200, body: 'OK' }
}
