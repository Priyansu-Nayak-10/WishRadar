import { useState } from 'react'
import ConfirmDialog from './ConfirmDialog.jsx'
import { SkeletonBlock } from '../Skeleton.jsx'
import { DEFAULT_BOT_USERNAME, DEFAULT_DEV_BOT_USERNAME } from '../../lib/telegramBot.js'

function resolveBotHandle(connection, telegramLink = '') {
  if (connection?.telegram_bot === 'dev') return `@${DEFAULT_DEV_BOT_USERNAME}`
  if (connection?.telegram_bot === 'main') return `@${DEFAULT_BOT_USERNAME}`
  const match = String(telegramLink || '').match(/t\.me\/([^/?]+)/i)
  return match ? `@${match[1]}` : ''
}

export default function TelegramCard({
  connection,
  loading = false,
  error = false,
  telegramLink = '',
  onConnect,
  onDisconnect,
  onRetry,
}) {
  const [showConfirmDisconnect, setShowConfirmDisconnect] = useState(false)
  const isPaused = Boolean(connection && connection.active === false)
  const botHandle = resolveBotHandle(connection, telegramLink)

  return (
    <div className="account-card" id="telegram-card">
      <div className="account-card__header">
        <div>
          <h3>Telegram Alerts</h3>
          <p className="account-card__subhead">Instant deal alerts right into your Telegram chat</p>
        </div>
      </div>

      <div className="telegram-card__body">
        {loading ? (
          <div className="account-skeleton-stack" aria-busy="true" aria-label="Loading Telegram status">
            <SkeletonBlock width="60%" height="16px" radius="6px" />
            <SkeletonBlock width="160px" height="38px" radius="10px" />
          </div>
        ) : error ? (
          <div className="telegram-error-row">
            <p>Couldn&apos;t load Telegram status.</p>
            <button
              type="button"
              className="lr-button lr-button--ghost"
              style={{ minHeight: '28px', padding: '0 10px', fontSize: '12px' }}
              onClick={onRetry}
            >
              Retry
            </button>
          </div>
        ) : isPaused ? (
          <div className="telegram-connected-box">
            <div className="telegram-connected-indicator telegram-connected-indicator--paused" role="status">
              <span className="live-dot live-dot--amber" aria-hidden="true" />
              <div>
                <p className="telegram-connected-text">
                  Alerts paused for <strong>@{connection.username || 'your Telegram account'}</strong>
                  {botHandle ? <> via <strong>{botHandle}</strong></> : null}
                </p>
                <span className="telegram-connected-hint">
                  {connection.inactive_reason
                    ? `Reason: ${connection.inactive_reason}. Reconnect to resume alerts.`
                    : 'Telegram stopped accepting messages. Reconnect to resume alerts.'}
                </span>
              </div>
            </div>
            <div className="telegram-action-row">
              <button
                type="button"
                className="lr-button lr-button--primary"
                onClick={onConnect}
                disabled={loading}
              >
                Reconnect Telegram
              </button>
              {telegramLink && (
                <a
                  className="telegram-link-btn"
                  href={telegramLink}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open {botHandle || 'Telegram Bot'} &rarr;
                </a>
              )}
              <button
                type="button"
                className="account-disconnect-btn"
                onClick={() => setShowConfirmDisconnect(true)}
                disabled={loading}
              >
                Disconnect Telegram
              </button>
            </div>
          </div>
        ) : connection ? (
          <div className="telegram-connected-box">
            <div className="telegram-connected-indicator">
              <span className="live-dot live-dot--green" aria-hidden="true" />
              <div>
                <p className="telegram-connected-text">
                  Connected to <strong>@{connection.username || 'your Telegram account'}</strong>
                  {botHandle ? <> via <strong>{botHandle}</strong></> : null}
                </p>
                <span className="telegram-connected-hint">You will receive instant alerts based on your preferences below.</span>
              </div>
            </div>
            <button
              type="button"
              className="account-disconnect-btn"
              onClick={() => setShowConfirmDisconnect(true)}
              disabled={loading}
            >
              Disconnect Telegram
            </button>
          </div>
        ) : (
          <div className="telegram-disconnected-box">
            <p className="telegram-intro-text">
              Connect your Telegram account to get notified whenever high-value deals or free games drop.
            </p>
            <div className="telegram-steps-list">
              <div className="telegram-step-item">
                <span className="step-num">1</span>
                <span>Click &quot;Connect Telegram&quot; below to generate a secure 15-minute link</span>
              </div>
              <div className="telegram-step-item">
                <span className="step-num">2</span>
                <span>Open the link in Telegram and press <strong>/start</strong></span>
              </div>
              <div className="telegram-step-item">
                <span className="step-num">3</span>
                <span>Done! Your alerts will start arriving automatically</span>
              </div>
            </div>

            <div className="telegram-action-row">
              <button
                type="button"
                className="lr-button lr-button--primary"
                onClick={onConnect}
                disabled={loading}
              >
                {loading ? 'Creating link...' : 'Connect Telegram'}
              </button>
              {telegramLink && (
                <a
                  className="telegram-link-btn"
                  href={telegramLink}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open {botHandle || 'Telegram Bot'} &rarr;
                </a>
              )}
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        isOpen={showConfirmDisconnect}
        title="Disconnect Telegram?"
        message="You will stop receiving instant Telegram notifications for free games and wishlist discounts. You can reconnect anytime."
        confirmLabel="Disconnect"
        cancelLabel="Cancel"
        isDestructive={true}
        onConfirm={() => {
          setShowConfirmDisconnect(false)
          onDisconnect()
        }}
        onCancel={() => setShowConfirmDisconnect(false)}
      />
    </div>
  )
}
