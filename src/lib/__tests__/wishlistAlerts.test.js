import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  titleKey,
  isConsoleGame,
  normalizeFreeTitle,
  evaluateWishlistDeal,
  shouldSendWishlistAlert,
  isAlertDue,
} from '../wishlistAlerts.js';

describe('wishlistAlerts pure functions', () => {
  it('titleKey normalizes titles properly', () => {
    assert.equal(titleKey('Spider-Man: Miles Morales'), 'spider man miles morales');
    assert.equal(titleKey('Grand Theft Auto V'), 'grand theft auto v');
    assert.equal(titleKey("Assassin's Creed Valhalla"), 'assassins creed valhalla');
  });

  it('normalizeFreeTitle strips giveaway and store tags cleanly', () => {
    assert.equal(
      normalizeFreeTitle('Mark of the Deep (Epic Games) Giveaway'),
      'Mark of the Deep'
    );
    assert.equal(
      normalizeFreeTitle('Ghostwire: Tokyo (GOG) Giveaway'),
      'Ghostwire: Tokyo'
    );
    assert.equal(
      normalizeFreeTitle('Dishonored 2 (Prime Gaming) Giveaway'),
      'Dishonored 2'
    );
    assert.equal(
      titleKey(normalizeFreeTitle('Mark of the Deep (Epic Games) Giveaway')),
      titleKey('Mark of the Deep')
    );
  });

  it('isConsoleGame detects pure console games correctly', () => {
    assert.equal(isConsoleGame({ platform: 'PlayStation 5' }), true);
    assert.equal(isConsoleGame('Xbox Series X/S'), true);
    assert.equal(isConsoleGame({ platform: 'Nintendo Switch' }), true);
    assert.equal(isConsoleGame({ platform: 'PC, PlayStation 5' }), false);
    assert.equal(isConsoleGame('Steam'), false);
    assert.equal(isConsoleGame({ platform: 'Windows' }), false);
    assert.equal(isConsoleGame({}), false);
  });

  describe('evaluateWishlistDeal', () => {
    const freeGiveaway = {
      isFree: true,
      price: 0,
      savings: 100,
      giveaway: { title: 'Ghostwire Tokyo' },
    };

    const modestDeal = {
      isFree: false,
      price: 49.99,
      retailPrice: 59.99,
      savings: 16.6,
      lowestPrice: 29.99,
    };

    const goodDealNotLowest = {
      isFree: false,
      price: 29.99,
      retailPrice: 59.99,
      savings: 50,
      lowestPrice: 19.99,
    };

    const goodDealNearLowest = {
      isFree: false,
      price: 20.99,
      retailPrice: 59.99,
      savings: 65,
      lowestPrice: 19.99, // 20.99 <= 19.99 * 1.10 (21.989) -> near lowest!
    };

    const tinyDiscount = {
      isFree: false,
      price: 54.99,
      retailPrice: 59.99,
      savings: 8,
      lowestPrice: 40,
    };

    it('always triggers for free giveaways', () => {
      const result = evaluateWishlistDeal(freeGiveaway, 'good');
      assert.equal(result.shouldAlert, true);
      assert.equal(result.isFree, true);
    });

    it('ignores deals with discount < 15% across all sensitivities', () => {
      assert.equal(evaluateWishlistDeal(tinyDiscount, 'any').shouldAlert, false);
      assert.equal(evaluateWishlistDeal(tinyDiscount, 'good').shouldAlert, false);
      assert.equal(evaluateWishlistDeal(tinyDiscount, 'great').shouldAlert, false);
    });

    it('handles "any" sensitivity (>= 25%)', () => {
      assert.equal(evaluateWishlistDeal(modestDeal, 'any').shouldAlert, false); // 16.6% < 25%
      assert.equal(evaluateWishlistDeal(goodDealNotLowest, 'any').shouldAlert, true); // 50% >= 25%
    });

    it('handles "good" sensitivity (>= 25% AND near lowest ever or fallback >= 40%)', () => {
      // Near lowest: 65% off, price 20.99 vs lowest 19.99
      const resNear = evaluateWishlistDeal(goodDealNearLowest, 'good');
      assert.equal(resNear.shouldAlert, true);
      assert.equal(resNear.isNearLow, true);

      // Not near lowest (29.99 vs 19.99 is > 10% above), but 50% >= 40% fallback
      const resNoLowest = evaluateWishlistDeal({ ...goodDealNotLowest, lowestPrice: null }, 'good');
      assert.equal(resNoLowest.shouldAlert, true);
    });

    it('handles "great" sensitivity (>= 50% OR at all-time low)', () => {
      const deal40 = { isFree: false, price: 30, retailPrice: 50, savings: 40, lowestPrice: 20 };
      assert.equal(evaluateWishlistDeal(deal40, 'great').shouldAlert, false);

      const deal50 = { isFree: false, price: 25, retailPrice: 50, savings: 50, lowestPrice: 20 };
      assert.equal(evaluateWishlistDeal(deal50, 'great').shouldAlert, true);

      const dealAtLowest = { isFree: false, price: 15, retailPrice: 20, savings: 25, lowestPrice: 15.5 };
      assert.equal(evaluateWishlistDeal(dealAtLowest, 'great').shouldAlert, true);
    });
  });

  describe('shouldSendWishlistAlert (anti-spam)', () => {
    const baseDeal = {
      isFree: false,
      savings: 50,
      price: 29.99,
      lowestPrice: 19.99,
    };

    it('blocks alert if notify is false', () => {
      const decision = shouldSendWishlistAlert({ notify: false }, baseDeal);
      assert.equal(decision.shouldAlert, false);
      assert.equal(decision.reason, 'Alerts disabled by user');
    });

    it('blocks alert if weekly cap of 3 is reached', () => {
      const savedGame = {
        notify: true,
        alert_count_this_week: 3,
        alert_week_start: new Date().toISOString(),
        last_alerted_discount: 30,
        last_alerted_price: 39.99,
      };
      const decision = shouldSendWishlistAlert(savedGame, baseDeal);
      assert.equal(decision.shouldAlert, false);
      assert.equal(decision.reason, 'Weekly limit of 3 alerts reached');
    });

    it('allows first alert when game was never alerted before', () => {
      const savedGame = { notify: true, last_alerted_discount: null, last_alerted_price: null };
      const decision = shouldSendWishlistAlert(savedGame, baseDeal, 'any');
      assert.equal(decision.shouldAlert, true);
    });

    it('blocks re-alert if discount is not 15 points deeper and not at all-time low', () => {
      const savedGame = {
        notify: true,
        last_alerted_at: new Date().toISOString(),
        last_alerted_discount: 45,
        last_alerted_price: 25.00,
      };
      // 50% is only 5 points deeper than 45%, and price 29.99 is higher than lastPrice 25.00
      const decision = shouldSendWishlistAlert(savedGame, baseDeal, 'any');
      assert.equal(decision.shouldAlert, false);
    });

    it('allows re-alert if discount is at least 15 points deeper', () => {
      const savedGame = {
        notify: true,
        last_alerted_at: new Date().toISOString(),
        last_alerted_discount: 30,
        last_alerted_price: 42.00,
      };
      // 50% is 20 points deeper than 30% (>= 15) -> allow
      const decision = shouldSendWishlistAlert(savedGame, baseDeal, 'any');
      assert.equal(decision.shouldAlert, true);
    });

    it('allows re-alert if price hits all-time low even if delta < 15', () => {
      const savedGame = {
        notify: true,
        last_alerted_at: new Date().toISOString(),
        last_alerted_discount: 45,
        last_alerted_price: 25.00,
      };
      const allTimeLowDeal = { ...baseDeal, price: 14.99, lowestPrice: 15.00 };
      const decision = shouldSendWishlistAlert(savedGame, allTimeLowDeal, 'any');
      assert.equal(decision.shouldAlert, true);
    });

    it('blocks re-alert on a plain 1-rupee price drop that is not 15% deeper or a new all-time low', () => {
      const savedGame = {
        notify: true,
        last_alerted_at: new Date().toISOString(),
        last_alerted_discount: 50,
        last_alerted_price: 500,
      };
      const oneRupeeDrop = {
        isFree: false,
        savings: 50,
        price: 499,
        lowestPrice: 300,
      };
      const decision = shouldSendWishlistAlert(savedGame, oneRupeeDrop, 'any');
      assert.equal(decision.shouldAlert, false);
    });

    it('allows re-alert when game becomes free after a discount alert', () => {
      const savedGame = {
        notify: true,
        last_alerted_at: new Date().toISOString(),
        last_alerted_discount: 50,
        last_alerted_price: 250,
      };
      const freeDeal = { isFree: true, savings: 100, price: 0, lowestPrice: 250 };
      const decision = shouldSendWishlistAlert(savedGame, freeDeal, 'great');
      assert.equal(decision.shouldAlert, true);
    });

    it('blocks re-alert when game is free and last alert was already for free', () => {
      const savedGame = {
        notify: true,
        last_alerted_at: new Date().toISOString(),
        last_alerted_discount: 100,
        last_alerted_price: 0,
      };
      const freeDeal = { isFree: true, savings: 100, price: 0, lowestPrice: 0 };
      const decision = shouldSendWishlistAlert(savedGame, freeDeal, 'great');
      assert.equal(decision.shouldAlert, false);
    });

    it('still enforces the 3-per-week cap even when +15% deeper or free', () => {
      const savedGame = {
        notify: true,
        last_alerted_at: new Date().toISOString(),
        last_alerted_discount: 20,
        last_alerted_price: 800,
        alert_count_this_week: 3,
        alert_week_start: new Date().toISOString(),
      };
      const freeDeal = { isFree: true, savings: 100, price: 0, lowestPrice: 0 };
      const decision = shouldSendWishlistAlert(savedGame, freeDeal, 'any');
      assert.equal(decision.shouldAlert, false);
      assert.equal(decision.reason, 'Weekly limit of 3 alerts reached');
    });
  });

  describe('isAlertDue pure function', () => {
    const start = new Date('2026-11-26T10:00:00Z');
    const end = new Date('2026-12-03T10:00:00Z');
    const dayBeforeTarget = new Date(start.getTime() - 24 * 60 * 60 * 1000); // 2026-11-25T10:00:00Z
    const midWindowTarget = new Date(start.getTime() + (end.getTime() - start.getTime()) / 2); // 2026-11-29T22:00:00Z
    const endingSoonTarget = new Date(end.getTime() - 6 * 60 * 60 * 1000); // 2026-12-03T04:00:00Z

    const candidates = [
      { kind: 'day_before', target: dayBeforeTarget },
      { kind: 'mid_window', target: midWindowTarget },
      { kind: 'ending_soon', target: endingSoonTarget },
    ];

    it('returns false if target is in the future', () => {
      const now = new Date('2026-11-24T12:00:00Z');
      assert.equal(isAlertDue({ kind: 'day_before', target: dayBeforeTarget, end, candidates, now }), false);
    });

    it('returns true when due time has arrived and window is active', () => {
      const now = new Date('2026-11-25T12:00:00Z');
      assert.equal(isAlertDue({ kind: 'day_before', target: dayBeforeTarget, end, candidates, now }), true);
    });

    it('returns false when window has already ended', () => {
      const now = new Date('2026-12-03T11:00:00Z'); // 1 hour past end
      assert.equal(isAlertDue({ kind: 'ending_soon', target: endingSoonTarget, end, candidates, now }), false);
      assert.equal(isAlertDue({ kind: 'day_before', target: dayBeforeTarget, end, candidates, now }), false);
    });

    it('skips day_before if mid_window or ending_soon is already due', () => {
      // mid_window is due at 2026-11-29T22:00:00Z. At 2026-11-30T00:00:00Z:
      const nowMid = new Date('2026-11-30T00:00:00Z');
      assert.equal(isAlertDue({ kind: 'day_before', target: dayBeforeTarget, end, candidates, now: nowMid }), false);
      assert.equal(isAlertDue({ kind: 'mid_window', target: midWindowTarget, end, candidates, now: nowMid }), true);

      // ending_soon is due at 2026-12-03T04:00:00Z. At 2026-12-03T05:00:00Z:
      const nowEnding = new Date('2026-12-03T05:00:00Z');
      assert.equal(isAlertDue({ kind: 'day_before', target: dayBeforeTarget, end, candidates, now: nowEnding }), false);
      assert.equal(isAlertDue({ kind: 'mid_window', target: midWindowTarget, end, candidates, now: nowEnding }), false);
      assert.equal(isAlertDue({ kind: 'ending_soon', target: endingSoonTarget, end, candidates, now: nowEnding }), true);
    });

    it('handles missing candidates, null end, and invalid inputs gracefully', () => {
      assert.equal(isAlertDue({ kind: 'ending_soon', target: null }), false);
      assert.equal(isAlertDue({ kind: 'ending_soon', target: new Date('2026-11-20T00:00:00Z'), end: null, now: new Date('2026-11-25T00:00:00Z') }), true);
      assert.equal(isAlertDue({ kind: 'ending_soon', target: 'invalid' }), false);
    });
  });
});
