// opponent.js - the computer player.
// It never cheats: both functions receive only a view from Game.viewFor(),
// which holds what a player at the table could see (its own cards, the
// cards played, the starter, the scores). Nothing here reads the game state.

(function (root) {
    "use strict";

    const Rules = (typeof module === "object" && module.exports) ? require("./rules.js") : root.Rules;
    const { rank, suit, value, scoreHand, pegScore } = Rules;

    // Average crib points for two cards thrown, over every two other crib
    // cards and every starter, all equally likely (computed exactly by
    // make-crib-table.mjs). Index: lower rank * 13 + higher rank.
    // Off-suit, and the same suit (where a five-card crib flush is possible).
    const CRIB_OFF = [5.532,4.435,4.555,5.464,5.726,4.253,4.075,4.118,4.034,3.952,4.19,3.85,3.741,0,5.825,6.833,4.841,5.756,4.362,4.277,4.229,4.132,4.064,4.302,3.962,3.854,0,0,6.161,5.492,6.421,4.268,4.349,4.284,4.11,4.14,4.377,4.038,3.929,0,0,0,6.136,6.991,4.961,4.173,4.298,4.198,4.136,4.374,4.034,3.926,0,0,0,0,8.993,7.085,6.408,5.75,5.73,7.021,7.258,6.918,6.81,0,0,0,0,0,6.29,5.533,4.894,5.572,3.834,4.071,3.732,3.623,0,0,0,0,0,0,6.108,6.759,4.348,3.72,4.018,3.679,3.57,0,0,0,0,0,0,0,5.635,4.926,4.298,3.942,3.662,3.554,0,0,0,0,0,0,0,0,5.53,4.84,4.483,3.55,3.501,0,0,0,0,0,0,0,0,0,5.463,5.044,4.11,3.408,0,0,0,0,0,0,0,0,0,0,5.929,5.006,4.303,0,0,0,0,0,0,0,0,0,0,0,5.249,3.964,0,0,0,0,0,0,0,0,0,0,0,0,5.032];
    const CRIB_SUITED = [5.532,4.477,4.597,5.506,5.769,4.295,4.117,4.16,4.076,3.994,4.213,3.892,3.784,0,5.825,6.875,4.883,5.798,4.404,4.319,4.271,4.174,4.107,4.325,4.005,3.896,0,0,6.161,5.534,6.463,4.31,4.391,4.326,4.152,4.182,4.4,4.08,3.971,0,0,0,6.136,7.033,5.004,4.215,4.34,4.24,4.178,4.397,4.076,3.968,0,0,0,0,8.993,7.128,6.45,5.792,5.772,7.063,7.281,6.961,6.852,0,0,0,0,0,6.29,5.575,4.937,5.614,3.876,4.094,3.774,3.665,0,0,0,0,0,0,6.108,6.801,4.39,3.762,4.041,3.721,3.612,0,0,0,0,0,0,0,5.635,4.968,4.34,3.965,3.705,3.596,0,0,0,0,0,0,0,0,5.53,4.882,4.506,3.592,3.544,0,0,0,0,0,0,0,0,0,5.463,5.067,4.153,3.45,0,0,0,0,0,0,0,0,0,0,5.929,5.029,4.326,0,0,0,0,0,0,0,0,0,0,0,5.249,4.006,0,0,0,0,0,0,0,0,0,0,0,0,5.032];

    function cribAverage(a, b) {
        const lo = Math.min(rank(a), rank(b)), hi = Math.max(rank(a), rank(b));
        return (suit(a) === suit(b) ? CRIB_SUITED : CRIB_OFF)[lo * 13 + hi];
    }

    // Every way to throw two of six cards, with what it is worth on average.
    // handScores: the kept four with each of the 46 starters it could see.
    // value: average hand points, plus the crib average when it is our crib,
    // minus it when it is theirs.
    function throwOptions(hand6, isDealer) {
        const unseen = [];
        for (let c = 0; c < 52; c++) if (!hand6.includes(c)) unseen.push(c);
        const options = [];
        for (let i = 0; i < 6; i++) {
            for (let j = i + 1; j < 6; j++) {
                const keep = hand6.filter((_, k) => k !== i && k !== j);
                const handScores = unseen.map(s => scoreHand(keep, s, false).total);
                const handAverage = handScores.reduce((a, b) => a + b, 0) / handScores.length;
                const crib = cribAverage(hand6[i], hand6[j]);
                options.push({
                    discard: [hand6[i], hand6[j]],
                    keep,
                    handScores,
                    handAverage,
                    cribAverage: crib,
                    value: handAverage + (isDealer ? crib : -crib)
                });
            }
        }
        options.sort((a, b) => b.value - a.value);
        return options;
    }

    // Near the end, the best average isn't always the best throw: if the
    // hand can carry us out, keep the throw most likely to reach 121.
    // Only when we need few enough points that the chance is real.
    function chooseDiscard(view) {
        const options = throwOptions(view.hand, view.isDealer);
        const need = 121 - view.myScore;
        if (need <= 24) {
            const chance = o => {
                const crib = view.isDealer ? o.cribAverage : 0;
                let n = 0;
                for (const s of o.handScores) if (s + crib >= need) n++;
                return n / o.handScores.length;
            };
            let best = options[0], bestChance = chance(best);
            for (const o of options) {
                const p = chance(o);
                if (p > bestChance + 0.02) { best = o; bestChance = p; }
            }
            return best.discard;
        }
        return options[0].discard;
    }

    // --- Pegging ----------------------------------------------------------
    // For each card we could play, deal the other player's unseen cards many
    // ways at random, play the rest of the hand out exactly for each deal
    // (both sides playing their best), and keep the card with the best
    // average of our points minus theirs. Reaching 121 counts as a win.

    const WIN_VALUE = 1000;

    // My points minus theirs from here to the end of pegging.
    // hands[0] is mine, hands[1] theirs. turn/last: 0 me, 1 them, -1 nobody.
    function search(hands, count, series, turn, last, scores) {
        const mine = hands[turn];
        let can = false;
        for (const c of mine) if (count + value(c) <= 31) { can = true; break; }
        if (!can) {
            const other = 1 - turn;
            for (const c of hands[other]) {
                if (count + value(c) <= 31) return search(hands, count, series, other, last, scores);
            }
            // Neither can play: the last player scores 1, unless the count is 0.
            let v = 0, sc = scores;
            if (count > 0) {
                sc = scores.slice();
                sc[last] += 1;
                if (sc[last] >= 121) return last === 0 ? WIN_VALUE : -WIN_VALUE;
                v = last === 0 ? 1 : -1;
            }
            if (hands[0].length === 0 && hands[1].length === 0) return v;
            return v + search(hands, 0, [], 1 - last, last, sc);
        }
        let best = turn === 0 ? -Infinity : Infinity;
        let ranksTried = 0;
        for (let i = 0; i < mine.length; i++) {
            const c = mine[i];
            if (count + value(c) > 31) continue;
            const r = rank(c);
            if (ranksTried & (1 << r)) continue;   // suits don't matter in pegging
            ranksTried |= 1 << r;
            const v = afterPlay(hands, count, series, turn, i, scores);
            if (turn === 0 ? v > best : v < best) best = v;
        }
        return best;
    }

    // The value of `turn` playing hands[turn][i].
    function afterPlay(hands, count, series, turn, i, scores) {
        const c = hands[turn][i];
        const held = hands[turn].filter((_, k) => k !== i);
        const next = turn === 0 ? [held, hands[1]] : [hands[0], held];
        const newSeries = series.concat([c]);
        const pts = pegScore(newSeries).total;
        const newCount = count + value(c);
        let sc = scores;
        if (pts > 0) {
            sc = scores.slice();
            sc[turn] += pts;
            if (sc[turn] >= 121) return turn === 0 ? WIN_VALUE : -WIN_VALUE;
        }
        const signed = turn === 0 ? pts : -pts;
        if (newCount === 31) return signed + search(next, 0, [], 1 - turn, turn, sc);
        return signed + search(next, newCount, newSeries, 1 - turn, turn, sc);
    }

    // The cards the other player might hold: not ours, not the starter,
    // not already played by them.
    function unseenCards(view) {
        const known = new Set(view.hand.concat(view.myDiscards || []));
        if (view.starter !== null) known.add(view.starter);
        for (const p of view.played) known.add(p.c);
        const pool = [];
        for (let c = 0; c < 52; c++) if (!known.has(c)) pool.push(c);
        return pool;
    }

    const SAMPLES = 40;

    function choosePlay(view, rng = Math.random) {
        const legal = view.held.filter(c => view.count + value(c) <= 31);
        if (legal.length === 0) throw new Error("no legal play");
        if (legal.length === 1) return legal[0];
        const pool = unseenCards(view);
        const n = view.theirHeldCount;
        const samples = n === 0 ? 1 : SAMPLES;
        const total = new Array(view.held.length).fill(0);
        const scores = [view.myScore, view.theirScore];
        for (let k = 0; k < samples; k++) {
            // A random hand of n unseen cards for them (partial shuffle).
            const p = pool.slice();
            for (let i = 0; i < n; i++) {
                const j = i + Math.floor(rng() * (p.length - i));
                [p[i], p[j]] = [p[j], p[i]];
            }
            const hands = [view.held, p.slice(0, n)];
            for (let i = 0; i < view.held.length; i++) {
                if (view.count + value(view.held[i]) <= 31) total[i] += afterPlay(hands, view.count, view.series, 0, i, scores);
            }
        }
        // Best average; ties go to the lower card, to keep the choice repeatable.
        let bestI = -1;
        for (let i = 0; i < view.held.length; i++) {
            if (view.count + value(view.held[i]) > 31) continue;
            if (bestI < 0 || total[i] > total[bestI] + 1e-9
                || (Math.abs(total[i] - total[bestI]) <= 1e-9 && view.held[i] < view.held[bestI])) bestI = i;
        }
        return view.held[bestI];
    }

    const api = { cribAverage, throwOptions, chooseDiscard, choosePlay };
    if (typeof module === "object" && module.exports) {
        module.exports = api;
    } else {
        root.Opponent = api;
    }
})(this);
