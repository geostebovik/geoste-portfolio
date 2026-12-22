// coach.js - grades your throw to the crib, and the trend over games.
// No screen code. The grade uses only what you could see when you threw:
// your six cards, whose crib it is and the scores.
// A throw's worth is an average over the cards you couldn't see: the kept
// hand over all 46 starters, plus the average crib when it is yours, minus
// it when it isn't. It leaves out pegging, so small gaps mean nothing.

(function (root) {
    "use strict";

    const Opponent = (typeof module === "object" && module.exports) ? require("./opponent.js") : root.Opponent;

    // Below this gap, two throws are too close to call: it isn't a mistake.
    // Measured by playing 363 pairs of throws out: the gap is right on average,
    // but one pair can be off by about 0.57 points, mostly from pegging. At 0.5
    // the better throw here really is better about 4 times in 5.
    const TOO_CLOSE = 0.5;

    // When either player needs this few points or fewer, the hand may decide
    // the game and the best average may be the wrong throw: no grade.
    const NEAR_END = 24;

    const KEEP_GAMES = 500;

    const sameTwo = (a, b) => a.includes(b[0]) && a.includes(b[1]);
    const round1 = x => Math.round(x * 10) / 10;

    // view: Game.viewFor(state, you) before throwing.
    // verdict: "best", "close" (too close to call), "cost" or "none" (not graded).
    // cost is 0 unless the verdict is "cost". Worths are rounded to a tenth.
    function gradeThrow(view, discard) {
        const threw = discard.slice();
        if (Math.max(view.myScore, view.theirScore) >= 121 - NEAR_END) return { verdict: "none", threw, cost: 0 };
        const options = Opponent.throwOptions(view.hand, view.isDealer);
        const best = options[0];
        const mine = options.find(o => sameTwo(o.discard, discard));
        const gap = best.value - mine.value;
        const verdict = gap < 1e-9 ? "best" : gap < TOO_CLOSE ? "close" : "cost";
        const worth = round1(mine.value), bestWorth = round1(best.value);
        return {
            verdict, threw, worth,
            best: verdict === "best" ? threw.slice() : best.discard.slice(),
            bestWorth,
            cost: verdict === "cost" ? round1(bestWorth - worth) : 0
        };
    }

    const sum = a => a.reduce((x, y) => x + y, 0);
    const mean = a => a.length ? sum(a) / a.length : null;

    // The graded costs in a list of grades.
    function costs(grades) {
        return grades.filter(g => g.verdict !== "none").map(g => g.cost);
    }

    // Add a finished game to the list, once: { id, won, costs }.
    function addGame(games, game) {
        if (games.some(g => g.id === game.id)) return games;
        return games.concat([game]).slice(-KEEP_GAMES);
    }

    // The last ten games against the ten before, in points lost per throw.
    // The change counts only when it is over twice its standard error:
    // anything smaller could be luck in the cards dealt.
    function trend(games) {
        const played = games.filter(g => g.costs.length > 0);
        const last = played.slice(-10).flatMap(g => g.costs);
        const before = played.length >= 20 ? played.slice(-20, -10).flatMap(g => g.costs) : [];
        const out = { games: played.length, last: mean(last), before: mean(before), change: null };
        if (before.length > 1 && last.length > 1) {
            const v = a => { const m = mean(a); return sum(a.map(x => (x - m) ** 2)) / (a.length - 1) / a.length; };
            const diff = out.last - out.before;
            out.change = Math.abs(diff) <= 2 * Math.sqrt(v(last) + v(before)) ? "unclear" : diff < 0 ? "better" : "worse";
        }
        return out;
    }

    const api = { TOO_CLOSE, NEAR_END, gradeThrow, costs, mean, addGame, trend };
    if (typeof module === "object" && module.exports) {
        module.exports = api;
    } else {
        root.Coach = api;
    }
})(this);
