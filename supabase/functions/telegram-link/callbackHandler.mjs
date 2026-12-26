import {
  buildAdminConnectPromptMessage,
  buildAdminConnectedMessage,
  buildDevHelpMessage,
  buildUserConnectedMessage,
  buildUserHelpMessage,
  buildUserLinkFailedMessage,
  buildUserPausedMessage,
  buildUserWelcomeBackMessage,
  buildUserWelcomeMessage,
} from './commands/messages.mjs'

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
  isCommandRateLimited,
  lookupConnectionStatus,
  lookupLinkCodeOwner,
  isAdminUser,
  consumeLinkCode,
  deactivateConnection,
  handleUserCommandFn,
  handleDevCommandFn,
}) {
  const chat = update?.message?.chat
  const text = update?.message?.text?.trim() || ''
  if (!chat?.id) return { handled: false, status: 'no_chat' }

  const helpMatch = text.match(/^\/help(?:@[\w]+)?$/i)
  if (helpMatch) {
    if (bot === 'dev') {
      const msg = buildDevHelpMessage()
      await telegram('sendMessage', {
        chat_id: chat.id,
        text: msg.text,
        parse_mode: msg.parseMode,
        disable_web_page_preview: true,
      })
      return { handled: true, status: 'help' }
    }
    let linked = false
    if (lookupConnectionStatus) {
      try {
        const { connection } = await lookupConnectionStatus({ chatId: String(chat.id), bot })
        linked = Boolean(connection && connection.active !== false)
      } catch {
        linked = false
      }
    }
    const msg = buildUserHelpMessage({ linked })
    await telegram('sendMessage', {
      chat_id: chat.id,
      text: msg.text,
      parse_mode: msg.parseMode,
      ...(msg.replyMarkup ? { reply_markup: msg.replyMarkup } : {}),
      disable_web_page_preview: true,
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

  const isStartCmd = /^\/start(?:@[\w]+)?(?:\s|$)/i.test(text)
  if (!isStartCmd) {
    if (isCommandRateLimited && isCommandRateLimited(chat.id)) {
      return { handled: true, status: 'command_rate_limited' }
    }
    if (bot === 'dev' && handleDevCommandFn) {
      const reply = await handleDevCommandFn({ text, chatId: chat.id })
      if (reply?.text) {
        await telegram('sendMessage', {
          chat_id: chat.id,
          text: reply.text,
          ...(reply.parseMode ? { parse_mode: reply.parseMode } : {}),
          ...(reply.replyMarkup ? { reply_markup: reply.replyMarkup } : {}),
          disable_web_page_preview: true,
        })
        return { handled: true, status: 'dev_command' }
      }
    }
    if (bot === 'main' && handleUserCommandFn) {
      const reply = await handleUserCommandFn({ text, chatId: chat.id })
      if (reply?.text) {
        await telegram('sendMessage', {
          chat_id: chat.id,
          text: reply.text,
          ...(reply.parseMode ? { parse_mode: reply.parseMode } : {}),
          ...(reply.replyMarkup ? { reply_markup: reply.replyMarkup } : {}),
          disable_web_page_preview: true,
        })
        return { handled: true, status: 'user_command' }
      }
    }
  }

  if (isRateLimited && isRateLimited(chat.id)) {
    return { handled: true, status: 'rate_limited' }
  }

  const startMatch = text.match(/^\/start(?:@[\w]+)?(?:\s+(.+))?$/i)
  if (!startMatch || !startMatch[1]) {
    if (bot === 'dev') {
      let devConnection = null
      let devDisplayName = null
      if (lookupConnectionStatus) {
        try {
          const res = await lookupConnectionStatus({ chatId: String(chat.id), bot: 'dev' })
          devConnection = res?.connection || null
          devDisplayName = res?.displayName || null
        } catch {
          devConnection = null
        }
      }
      if (devConnection?.active === true && handleDevCommandFn) {
        const reply = await handleDevCommandFn({
          text: '/start',
          chatId: chat.id,
          displayName: devDisplayName,
        })
        if (reply?.text) {
          await telegram('sendMessage', {
            chat_id: chat.id,
            text: reply.text,
            ...(reply.parseMode ? { parse_mode: reply.parseMode } : {}),
            ...(reply.replyMarkup ? { reply_markup: reply.replyMarkup } : {}),
            disable_web_page_preview: true,
          })
          return { handled: true, status: 'start_no_code' }
        }
      }
      const promptMsg = buildAdminConnectPromptMessage()
      await telegram('sendMessage', {
        chat_id: chat.id,
        text: promptMsg.text,
        parse_mode: promptMsg.parseMode,
        reply_markup: promptMsg.replyMarkup,
        disable_web_page_preview: true,
      })
      return { handled: true, status: 'dev_connect_required' }
    }

    let msg = buildUserWelcomeMessage()
    if (lookupConnectionStatus) {
      try {
        const { connection, displayName, error } = await lookupConnectionStatus({
          chatId: String(chat.id),
          bot,
        })
        if (error) {
          console.warn('[telegram-link] Connection status lookup failed on bare /start')
        } else if (connection?.active === true) {
          msg = buildUserWelcomeBackMessage(displayName)
        } else if (connection?.active === false) {
          msg = buildUserPausedMessage()
        }
      } catch {
        console.warn('[telegram-link] Connection status lookup threw on bare /start')
      }
    }
    await telegram('sendMessage', {
      chat_id: chat.id,
      text: msg.text,
      ...(msg.parseMode ? { parse_mode: msg.parseMode } : {}),
      ...(msg.replyMarkup ? { reply_markup: msg.replyMarkup } : {}),
      disable_web_page_preview: true,
    })
    return { handled: true, status: 'start_no_code' }
  }

  const code = startMatch[1].trim().toUpperCase()
  if (!/^[A-F0-9]{32}$/.test(code)) {
    const failed = buildUserLinkFailedMessage()
    await telegram('sendMessage', {
      chat_id: chat.id,
      text: failed.text,
      parse_mode: failed.parseMode,
      reply_markup: failed.replyMarkup,
      disable_web_page_preview: true,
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

  const { userId, displayName, error: linkError } = await consumeLinkCode({
    code,
    chatId: String(chat.id),
    username: null,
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
    const failed = buildUserLinkFailedMessage()
    await telegram('sendMessage', {
      chat_id: chat.id,
      text: failed.text,
      parse_mode: failed.parseMode,
      reply_markup: failed.replyMarkup,
      disable_web_page_preview: true,
    })
    return { handled: true, status: 'expired_or_invalid' }
  }

  if (bot === 'dev') {
    let reply = null
    if (handleDevCommandFn) {
      reply = await handleDevCommandFn({
        text: '/start',
        chatId: chat.id,
        displayName,
        connectedNow: true,
      })
    }
    const adminMsg = reply?.text ? reply : buildAdminConnectedMessage({ name: displayName })
    await telegram('sendMessage', {
      chat_id: chat.id,
      text: adminMsg.text,
      ...(adminMsg.parseMode ? { parse_mode: adminMsg.parseMode } : {}),
      ...(adminMsg.replyMarkup ? { reply_markup: adminMsg.replyMarkup } : {}),
      disable_web_page_preview: true,
    })
    return { handled: true, status: 'connected' }
  }

  const connected = buildUserConnectedMessage(displayName)
  await telegram('sendMessage', {
    chat_id: chat.id,
    text: connected.text,
    parse_mode: connected.parseMode,
    disable_web_page_preview: true,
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
  handleUserCallbackFn,
  handleDevCallbackFn,
  onUnauthorizedDevAttempt,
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
    if (onUnauthorizedDevAttempt) {
      await Promise.resolve(onUnauthorizedDevAttempt({ update })).catch(() => {})
    }
    return { status: 200, body: 'OK' }
  }

  if (update?.callback_query) {
    const data = update.callback_query?.data
    const callbackQueryId = update.callback_query?.id
    const chatId = update.callback_query?.message?.chat?.id ?? update.callback_query?.from?.id
    const messageId = update.callback_query?.message?.message_id
    const hasCaption = typeof update.callback_query?.message?.caption === 'string'
    const originalText =
      update.callback_query?.message?.caption ?? update.callback_query?.message?.text ?? ''

    if (bot === 'dev' && data === 'td:noop') {
      if (callbackQueryId) {
        await telegram('answerCallbackQuery', {
          callback_query_id: callbackQueryId,
          text: 'Test alert only — no data changed.',
        }).catch(() => {})
      }
      return { status: 200, body: 'OK' }
    }

    if (bot === 'dev' && handleDevCallbackFn && /^dev:(status|jobs|logs|delivery)$/.test(String(data || ''))) {
      const cmdText = `/${String(data).slice(4)}`
      const reply = await handleDevCallbackFn({ text: cmdText, chatId })
      if (callbackQueryId) {
        await telegram('answerCallbackQuery', { callback_query_id: callbackQueryId }).catch(() => {})
      }
      if (reply?.text && chatId != null) {
        await telegram('sendMessage', {
          chat_id: chatId,
          text: reply.text,
          ...(reply.parseMode ? { parse_mode: reply.parseMode } : {}),
          ...(reply.replyMarkup ? { reply_markup: reply.replyMarkup } : {}),
          disable_web_page_preview: true,
        }).catch(() => {})
      }
      return { status: 200, body: 'OK' }
    }

    if (bot === 'dev' && handleDevCallbackFn && /^da:/.test(String(data || ''))) {
      const outcome = await handleDevCallbackFn({ data, chatId })
      if (callbackQueryId) {
        await telegram('answerCallbackQuery', {
          callback_query_id: callbackQueryId,
          ...(outcome?.answerText ? { text: outcome.answerText } : {}),
        }).catch(() => {})
      }
      if (outcome?.edit && messageId != null && chatId != null) {
        await telegram('editMessageText', {
          chat_id: chatId,
          message_id: messageId,
          text: outcome.edit.text,
          ...(outcome.edit.parseMode ? { parse_mode: outcome.edit.parseMode } : {}),
          ...(outcome.edit.replyMarkup ? { reply_markup: outcome.edit.replyMarkup } : {}),
          disable_web_page_preview: true,
        }).catch(() => {})
      }
      return { status: 200, body: 'OK' }
    }

    if (bot === 'main' && handleUserCallbackFn && !parseAlertCallbackData(data)) {
      const outcome = await handleUserCallbackFn({ data, chatId })
      if (callbackQueryId) {
        await telegram('answerCallbackQuery', {
          callback_query_id: callbackQueryId,
          ...(outcome?.answerText ? { text: outcome.answerText } : {}),
        }).catch(() => {})
      }
      if (outcome?.send?.text && chatId != null) {
        await telegram('sendMessage', {
          chat_id: chatId,
          text: outcome.send.text,
          ...(outcome.send.parseMode ? { parse_mode: outcome.send.parseMode } : {}),
          ...(outcome.send.replyMarkup ? { reply_markup: outcome.send.replyMarkup } : {}),
          disable_web_page_preview: true,
        }).catch(() => {})
      } else if (outcome?.edit && messageId != null && chatId != null) {
        await telegram('editMessageText', {
          chat_id: chatId,
          message_id: messageId,
          text: outcome.edit.text,
          ...(outcome.edit.parseMode ? { parse_mode: outcome.edit.parseMode } : {}),
          ...(outcome.edit.replyMarkup ? { reply_markup: outcome.edit.replyMarkup } : {}),
          disable_web_page_preview: true,
        }).catch(() => {})
      } else if (outcome?.appendStatusLine && messageId != null && chatId != null) {
        const limit = hasCaption ? 1024 : 4096
        const suffix = `\n\n${outcome.appendStatusLine}`
        const maxBase = Math.max(0, limit - suffix.length)
        const base =
          originalText.length > maxBase
            ? `${originalText.slice(0, Math.max(0, maxBase - 1))}…`
            : originalText
        const updatedText = `${base}${suffix}`
        const method = hasCaption ? 'editMessageCaption' : 'editMessageText'
        const payload = hasCaption ? { caption: updatedText } : { text: updatedText }
        await telegram(method, {
          chat_id: chatId,
          message_id: messageId,
          ...payload,
          ...(outcome.keepExistingButtons && update.callback_query?.message?.reply_markup
            ? { reply_markup: update.callback_query.message.reply_markup }
            : {}),
        }).catch(() => {})
      }
      return { status: 200, body: 'OK' }
    }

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
