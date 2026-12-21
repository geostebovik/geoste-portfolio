// rules.js - cards, hand and crib scoring, pegging scores.
// No screen code here, so Node can test it without a browser.
// A card is a number 0-51: rank = card % 13 (0 = ace ... 12 = king),
// suit = floor(card / 13) (0 spades, 1 hearts, 2 diamonds, 3 clubs).

(function (root) {
    "use strict";

    const RANK_NAMES = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
    const SUIT_NAMES = ["♠", "♥", "♦", "♣"];
    const JACK = 10;

    function rank(c) { return c % 13; }
    function suit(c) { return Math.floor(c / 13); }
    function value(c) { return Math.min(rank(c) + 1, 10); }   // pip value: faces count 10
    function isRed(c) { const s = suit(c); return s === 1 || s === 2; }
    function label(c) { return RANK_NAMES[rank(c)] + SUIT_NAMES[suit(c)]; }

    // Are these cards a run: all ranks different and consecutive?
    function isRun(cards) {
        let lo = 99, hi = -1, seen = 0;
        for (const c of cards) {
            const r = rank(c);
            if (seen & (1 << r)) return false;
            seen |= 1 << r;
            if (r < lo) lo = r;
            if (r > hi) hi = r;
        }
        return hi - lo === cards.length - 1;
    }

    // Score a four-card hand (or the crib) with the starter.
    // Returns { total, items }, each item { kind, cards, points } with kind
    // "fifteen", "pair", "run", "flush" or "nobs". The dealer's 2 for a jack
    // turned as starter is not here: it is scored when the starter is cut.
    function scoreHand(hand, starter, isCrib) {
        const all = hand.concat([starter]);
        const items = [];

        // Fifteens: every combination of cards adding to 15.
        for (let mask = 1; mask < 32; mask++) {
            let sum = 0;
            for (let i = 0; i < 5; i++) if (mask & (1 << i)) sum += value(all[i]);
            if (sum === 15) {
                items.push({ kind: "fifteen", cards: all.filter((_, i) => mask & (1 << i)), points: 2 });
            }
        }

        // Pairs: every two cards of the same rank (three of a kind = 3 pairs).
        for (let i = 0; i < 5; i++) {
            for (let j = i + 1; j < 5; j++) {
                if (rank(all[i]) === rank(all[j])) items.push({ kind: "pair", cards: [all[i], all[j]], points: 2 });
            }
        }

        // Runs: only the longest length counts, once for each way to make it
        // (a double run of three is two runs of three). Five cards can't hold
        // two runs of different lengths, so the longest is the only one.
        for (let len = 5; len >= 3; len--) {
            let found = false;
            for (let mask = 1; mask < 32; mask++) {
                let bits = 0;
                for (let i = 0; i < 5; i++) if (mask & (1 << i)) bits++;
                if (bits !== len) continue;
                const cards = all.filter((_, i) => mask & (1 << i));
                if (isRun(cards)) {
                    items.push({ kind: "run", cards: cards.sort((a, b) => rank(a) - rank(b)), points: len });
                    found = true;
                }
            }
            if (found) break;
        }

        // Flush: four in the hand, five with the starter. The crib needs all five.
        const s = suit(hand[0]);
        if (hand.every(c => suit(c) === s)) {
            if (suit(starter) === s) {
                items.push({ kind: "flush", cards: all.slice(), points: 5 });
            } else if (!isCrib) {
                items.push({ kind: "flush", cards: hand.slice(), points: 4 });
            }
        }

        // Nobs: the jack of the starter's suit, in the hand.
        for (const c of hand) {
            if (rank(c) === JACK && suit(c) === suit(starter)) items.push({ kind: "nobs", cards: [c], points: 1 });
        }

        let total = 0;
        for (const it of items) total += it.points;
        return { total, items };
    }

    // Points for the card just played in pegging. `series` is the cards played
    // since the count last started at 0, the new card last.
    // Returns { count, total, items }, items { kind, points, n }.
    function pegScore(series) {
        let count = 0;
        for (const c of series) count += value(c);
        const items = [];
        if (count === 15) items.push({ kind: "fifteen", points: 2 });
        if (count === 31) items.push({ kind: "thirty-one", points: 2 });

        // Pairs: how many cards at the end share the new card's rank.
        const last = rank(series[series.length - 1]);
        let same = 1;
        for (let i = series.length - 2; i >= 0 && rank(series[i]) === last; i--) same++;
        if (same >= 2) items.push({ kind: "pair", n: same, points: [0, 0, 2, 6, 12][same] });

        // Runs: the longest run among the last cards, in any order.
        if (same === 1) {
            for (let len = series.length; len >= 3; len--) {
                if (isRun(series.slice(series.length - len))) {
                    items.push({ kind: "run", n: len, points: len });
                    break;
                }
            }
        }

        let total = 0;
        for (const it of items) total += it.points;
        return { count, total, items };
    }

    const api = { RANK_NAMES, SUIT_NAMES, JACK, rank, suit, value, isRed, label, isRun, scoreHand, pegScore };
    if (typeof module === "object" && module.exports) {
        module.exports = api;
    } else {
        root.Rules = api;
    }
})(this);
