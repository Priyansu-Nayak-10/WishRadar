export function timingSafeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false
  const encoder = new TextEncoder()
  const bytesA = encoder.encode(a)
  const bytesB = encoder.encode(b)
  const maxLen = Math.max(bytesA.length, bytesB.length)
  let diff = bytesA.length ^ bytesB.length
  for (let i = 0; i < maxLen; i++) {
    diff |= (bytesA[i] || 0) ^ (bytesB[i] || 0)
  }
  return diff === 0 && bytesA.length > 0
}

export function verifyWebhookSecret(providedSecret, expectedSecret) {
  if (!expectedSecret || !providedSecret) return false
  return timingSafeEqual(providedSecret, expectedSecret)
}

export function resolveBotFromSecret(providedSecret, { mainSecret, devSecret } = {}) {
  if (!providedSecret) return null
  if (mainSecret && timingSafeEqual(providedSecret, mainSecret)) return 'main'
  if (devSecret && timingSafeEqual(providedSecret, devSecret)) return 'dev'
  return null
}

export function isDuplicateChatError(error) {
  if (!error) return false
  if (error.code === '23505') return true
  const msg = String(error.message || error.details || '').toLowerCase()
  return msg.includes('23505') || msg.includes('duplicate key')
}

export const BARE_START_CONNECTED_TEXT =
  "You're already connected to WishRadar. Free-game alerts will arrive here. Send /stop to pause them or /help for commands."
export const BARE_START_PAUSED_TEXT =
  'Alerts are paused for this chat. Open WishRadar, choose Account, and select Reconnect Telegram to turn them back on.'
export const BARE_START_UNLINKED_TEXT =
  'Open WishRadar, choose Account, and select Connect Telegram to get a one-time link.'

export async function handleBotMessage({
  update,
  bot = 'main',
  telegram,
  isRateLimited,
  lookupConnectionStatus,
  lookupLinkCodeOwner,
  isAdminUser,
  consumeLinkCode,
  deactivateConnection,
}) {
  const chat = update?.message?.chat
  const text = update?.message?.text?.trim() || ''
  if (!chat?.id) return { handled: false, status: 'no_chat' }

  const helpMatch = text.match(/^\/help(?:@[\w]+)?$/i)
  if (helpMatch) {
    await telegram('sendMessage', {
      chat_id: chat.id,
      text: [
        'WishRadar Bot Commands:',
        '/start - Connect your Telegram account using a one-time link from Account settings',
        '/stop - Pause alerts for this chat',
        '/help - Show this help message',
        '',
        'Manage your settings at https://wishradar.vercel.app/account',
      ].join('\n'),
    })
    return { handled: true, status: 'help' }
  }

  const stopMatch = text.match(/^\/stop(?:@[\w]+)?$/i)
  if (stopMatch) {
    const result = deactivateConnection
      ? await deactivateConnection({ chatId: String(chat.id), bot })
      : { error: null }
    if (result?.error) {
      await telegram('sendMessage', {
        chat_id: chat.id,
        text: 'Could not pause alerts right now. Please try again or disconnect from Account settings.',
      })
      return { handled: true, status: 'stop_error' }
    }
    await telegram('sendMessage', {
      chat_id: chat.id,
      text: 'Alerts paused for this chat. Reconnect anytime from https://wishradar.vercel.app/account.',
    })
    return { handled: true, status: 'stopped' }
  }

  if (isRateLimited && isRateLimited(chat.id)) {
    return { handled: true, status: 'rate_limited' }
  }

  const startMatch = text.match(/^\/start(?:@[\w]+)?(?:\s+(.+))?$/i)
  if (!startMatch || !startMatch[1]) {
    let replyText = BARE_START_UNLINKED_TEXT
    if (lookupConnectionStatus) {
      try {
        const { connection, error } = await lookupConnectionStatus({
          chatId: String(chat.id),
          bot,
        })
        if (error) {
          console.warn('[telegram-link] Connection status lookup failed on bare /start')
        } else if (connection?.active === true) {
          replyText = BARE_START_CONNECTED_TEXT
        } else if (connection?.active === false) {
          replyText = BARE_START_PAUSED_TEXT
        }
      } catch {
        console.warn('[telegram-link] Connection status lookup threw on bare /start')
      }
    }
    await telegram('sendMessage', {
      chat_id: chat.id,
      text: replyText,
    })
    return { handled: true, status: 'start_no_code' }
  }

  const code = startMatch[1].trim().toUpperCase()
  if (!/^[A-F0-9]{32}$/.test(code)) {
    await telegram('sendMessage', {
      chat_id: chat.id,
      text: 'This WishRadar link is invalid or expired. Create a new one in your Account page.',
    })
    return { handled: true, status: 'invalid_code' }
  }

  // Check role before consuming the link code so wrong-bot attempts never burn a valid code.
  if (lookupLinkCodeOwner && isAdminUser) {
    const { userId: ownerUserId, error: lookupError } = await lookupLinkCodeOwner(code)
    if (lookupError) {
      await telegram('sendMessage', {
        chat_id: chat.id,
        text: 'WishRadar could not verify this link. Please try again.',
      })
      return { handled: true, status: 'lookup_error' }
    }
    if (ownerUserId) {
      const { isAdmin, error: adminError } = await isAdminUser(ownerUserId)
      if (adminError) {
        await telegram('sendMessage', {
          chat_id: chat.id,
          text: 'WishRadar could not verify this link. Please try again.',
        })
        return { handled: true, status: 'admin_check_error' }
      }
      if (bot === 'dev' && !isAdmin) {
        await telegram('sendMessage', {
          chat_id: chat.id,
          text: 'This bot is for testing only.',
        })
        return { handled: true, status: 'rejected_non_admin_dev' }
      }
      if (bot === 'main' && isAdmin) {
        await telegram('sendMessage', {
          chat_id: chat.id,
          text: 'This is an admin account. Please connect through the developer bot.',
        })
        return { handled: true, status: 'rejected_admin_main' }
      }
    }
  }

  const { userId, error: linkError } = await consumeLinkCode({
    code,
    chatId: String(chat.id),
    username: chat.username || null,
    bot,
  })

  if (linkError) {
    if (isDuplicateChatError(linkError)) {
      await telegram('sendMessage', {
        chat_id: chat.id,
        text: 'This Telegram chat is already linked to another WishRadar account.',
      })
      return { handled: true, status: 'duplicate_chat' }
    }
    await telegram('sendMessage', {
      chat_id: chat.id,
      text: 'WishRadar could not verify this link. Please try again.',
    })
    return { handled: true, status: 'link_error' }
  }

  if (!userId) {
    await telegram('sendMessage', {
      chat_id: chat.id,
      text: 'This WishRadar link is invalid or expired. Create a new one in your Account page.',
    })
    return { handled: true, status: 'expired_or_invalid' }
  }

  await telegram('sendMessage', {
    chat_id: chat.id,
    text: 'Telegram connected successfully to WishRadar. Free-game alerts are ready to be configured.',
  })
  return { handled: true, status: 'connected' }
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
