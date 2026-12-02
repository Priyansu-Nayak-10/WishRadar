import { buildAlertMessage } from './lib/telegramAlertHelpers.mjs'

const samples = [
  {
    kind: 'mid_window',
    now: new Date('2026-12-05T05:30:00.000Z'),
    window: {
      title: 'Sample Free Game',
      platform: 'PC',
      store: 'Epic Games Store',
      image: 'https://cdn.example/sample-free-game.jpg',
      worth: { amount: 999, currency: 'INR' },
      end_at: '2026-12-07T18:00:00.000Z',
      link: 'https://store.epicgames.com/',
    },
  },
  {
    kind: 'wishlist_deal',
    now: new Date('2026-12-05T05:30:00.000Z'),
    title: 'Sample Deal Game',
    image: 'https://cdn.example/sample-deal-game.jpg',
    platform: 'PC',
    deal: {
      store: 'Steam',
      price: 499,
      regular: 999,
      cut: 50,
      historyLow: 499,
      isLowestEver: true,
      currency: 'INR',
      expiry: '2026-12-08T18:00:00.000Z',
      url: 'https://store.steampowered.com/',
    },
  },
]

console.log('DRY RUN ONLY: sample Telegram payloads; no network calls are made.')
for (const sample of samples) {
  const message = buildAlertMessage(sample)
  console.log(
    JSON.stringify(
      {
        method: message.photo ? 'sendPhoto' : 'sendMessage',
        photo: message.photo,
        caption: message.photo ? message.text : undefined,
        text: message.photo ? undefined : message.text,
        parse_mode: message.parseMode,
        reply_markup: message.replyMarkup,
      },
      null,
      2
    )
  )
}
