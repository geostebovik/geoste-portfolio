// game.js - one game of two-player, six-card Cribbage to 121, as plain data.
// No screen code: the page draws `state`, Node tests drive it directly.
// Player 0 is you, player 1 the computer. The whole state is plain JSON,
// so the page can save it after every move and resume it exactly.
// viewFor() is the only thing the opponent ever receives (see opponent.js).

(function (root) {
    "use strict";

    const Rules = (typeof module === "object" && module.exports) ? require("./rules.js") : root.Rules;
    const { rank, value, label, scoreHand, pegScore } = Rules;

    const WIN = 121;
    const NAMES = ["You", "Computer"];

    // A small seeded random number generator (mulberry32), for repeatable tests.
    function seeded(seed) {
        let a = seed >>> 0;
        return function () {
            a = (a + 0x6D2B79F5) >>> 0;
            let t = a;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function shuffled(rng) {
        const deck = [];
        for (let c = 0; c < 52; c++) deck.push(c);
        for (let i = 51; i > 0; i--) {
            const j = Math.floor(rng() * (i + 1));
            [deck[i], deck[j]] = [deck[j], deck[i]];
        }
        return deck;
    }

    function note(state, text, who = -1) {
        state.log.push({ text, who });
        if (state.log.length > 30) state.log.shift();
    }

    // Peg points. The back peg moves up to where the front peg was. Reaching
    // 121 ends the game at once, even in the middle of a count.
    function addPoints(state, p, points, why) {
        if (state.phase === "over" || points <= 0) return;
        state.back[p] = state.scores[p];
        state.scores[p] = Math.min(WIN, state.scores[p] + points);
        note(state, NAMES[p] + ": " + why, p);
        if (state.scores[p] >= WIN) {
            state.phase = "over";
            state.winner = p;
            note(state, p === 0 ? "You win " + state.scores[0] + " to " + state.scores[1] + "."
                : "The computer wins " + state.scores[1] + " to " + state.scores[0] + ".", p);
        }
    }

    // A new game starts with the cut for deal: the lower card deals
    // (ace low); equal ranks cut again.
    function newGame(rng = Math.random) {
        let a, b;
        do {
            const deck = shuffled(rng);
            a = deck[0];
            b = deck[1];
        } while (rank(a) === rank(b));
        const state = {
            v: 1,
            phase: "cut",
            scores: [0, 0],
            back: [0, 0],
            cuts: [a, b],
            dealer: rank(a) < rank(b) ? 0 : 1,
            hand: 0,              // hands dealt so far
            hands: [[], []],      // cards held (six, then the four kept)
            discards: [null, null],
            crib: [],
            starter: null,
            rest: [],             // the undealt cards, starter not yet cut
            peg: null,
            show: null,
            winner: null,
            log: []
        };
        note(state, "You cut " + label(a) + ", the computer cut " + label(b) + ". "
            + (state.dealer === 0 ? "You deal." : "The computer deals."));
        return state;
    }

    // Deal six cards each, one at a time, starting with the non-dealer.
    function deal(state, rng = Math.random) {
        const deck = shuffled(rng);
        state.hands = [[], []];
        for (let i = 0; i < 12; i++) {
            const p = (state.dealer + 1 + i) % 2;
            state.hands[p].push(deck[i]);
        }
        state.rest = deck.slice(12);
        state.discards = [null, null];
        state.crib = [];
        state.starter = null;
        state.peg = null;
        state.show = null;
        state.hand++;
        state.phase = "discard";
        note(state, (state.dealer === 0 ? "Your" : "The computer's") + " deal, hand " + state.hand + ".");
    }

    // A player puts two cards in the crib. When both have, the starter is cut.
    function discard(state, p, cards, rng = Math.random) {
        if (state.phase !== "discard" || state.discards[p] !== null) throw new Error("not discarding");
        if (cards.length !== 2 || cards[0] === cards[1] || !cards.every(c => state.hands[p].includes(c))) {
            throw new Error("bad discard");
        }
        state.discards[p] = cards.slice();
        state.hands[p] = state.hands[p].filter(c => !cards.includes(c));
        if (state.discards[0] && state.discards[1]) {
            state.crib = state.discards[0].concat(state.discards[1]);
            cutStarter(state, rng);
        }
    }

    // The non-dealer cuts, the dealer turns the starter. A jack gives the dealer 2.
    function cutStarter(state, rng) {
        const i = Math.floor(rng() * state.rest.length);
        state.starter = state.rest[i];
        state.rest.splice(i, 1);
        note(state, "Starter: " + label(state.starter) + ".");
        state.phase = "peg";
        state.peg = {
            held: [state.hands[0].slice(), state.hands[1].slice()],  // cards not yet played
            count: 0,
            series: [],      // cards since the count was last 0: { p, c }
            prev: [],        // the series before it
            played: [],      // every card played this hand: { p, c }
            turn: 1 - state.dealer,
            last: -1,        // who played last
            go: [false, false]
        };
        if (rank(state.starter) === Rules.JACK) addPoints(state, state.dealer, 2, "2 for his heels");
        settle(state);
    }

    function legalPlays(state, p) {
        const pg = state.peg;
        if (state.phase !== "peg") return [];
        return pg.held[p].filter(c => pg.count + value(c) <= 31);
    }

    function describePeg(score) {
        const parts = score.items.map(it => {
            if (it.kind === "fifteen") return "fifteen";
            if (it.kind === "thirty-one") return "thirty-one";
            if (it.kind === "pair") return it.n === 2 ? "a pair" : it.n === 3 ? "three of a kind" : "four of a kind";
            return "a run of " + it.n;
        });
        return parts.join(" and ") + " for " + score.total;
    }

    // Play a card in pegging. Points score at once; then goes are settled.
    function play(state, p, c) {
        const pg = state.peg;
        if (state.phase !== "peg" || pg.turn !== p) throw new Error("not your turn");
        if (!legalPlays(state, p).includes(c)) throw new Error("card can't be played");
        pg.held[p] = pg.held[p].filter(x => x !== c);
        pg.series.push({ p, c });
        pg.played.push({ p, c });
        const score = pegScore(pg.series.map(s => s.c));
        pg.count = score.count;
        pg.last = p;
        note(state, NAMES[p] + " played " + label(c) + ", count " + pg.count + ".", p);
        if (score.total > 0) addPoints(state, p, score.total, describePeg(score));
        if (state.phase !== "peg") return;
        if (pg.count === 31) newSeries(pg);
        pg.turn = 1 - p;
        settle(state);
    }

    function newSeries(pg) {
        pg.prev = pg.series;   // kept for the screen only: the cards just finished
        pg.count = 0;
        pg.series = [];
        pg.go = [false, false];
    }

    // Move on until someone has a card to play: a player who can't play says
    // go; when neither can, the last player scores 1 (for the go, or for the
    // last card) and the count starts again with the other player. When all
    // eight cards are out, the hands are shown.
    function settle(state) {
        const pg = state.peg;
        while (state.phase === "peg") {
            if (pg.held[0].length === 0 && pg.held[1].length === 0) {
                if (pg.count > 0) addPoints(state, pg.last, 1, "1 for last card");
                if (state.phase === "peg") startShow(state);
                return;
            }
            const p = pg.turn;
            if (legalPlays(state, p).length > 0) return;
            if (legalPlays(state, 1 - p).length > 0) {
                if (pg.held[p].length > 0 && !pg.go[p]) {
                    pg.go[p] = true;
                    note(state, NAMES[p] + (p === 0 ? " say go." : " says go."), p);
                }
                pg.turn = 1 - p;
                return;
            }
            // Neither can play.
            addPoints(state, pg.last, 1, "1 for the go");
            newSeries(pg);
            pg.turn = 1 - pg.last;
        }
    }

    // The show: non-dealer's hand, dealer's hand, then the crib. Each one's
    // points are pegged as it is shown, so the game can end part-way.
    function startShow(state) {
        state.phase = "show";
        state.show = { step: -1 };
        nextShow(state);
    }

    // The hand shown at a step: { owner, cards, isCrib }.
    function showing(state, step) {
        const nd = 1 - state.dealer;
        if (step === 0) return { owner: nd, cards: state.hands[nd], isCrib: false };
        if (step === 1) return { owner: state.dealer, cards: state.hands[state.dealer], isCrib: false };
        return { owner: state.dealer, cards: state.crib, isCrib: true };
    }

    // Next: the next hand shown, or after the crib, a new deal.
    function nextShow(state, rng = Math.random) {
        if (state.phase !== "show") throw new Error("not showing");
        if (state.show.step === 2) {
            state.dealer = 1 - state.dealer;
            deal(state, rng);
            return;
        }
        const step = ++state.show.step;
        const h = showing(state, step);
        const score = scoreHand(h.cards, state.starter, h.isCrib);
        state.show.score = score.total;
        const what = h.isCrib ? (h.owner === 0 ? "your crib" : "the crib") : (h.owner === 0 ? "your hand" : "the hand");
        if (score.total > 0) addPoints(state, h.owner, score.total, score.total + " in " + what);
        else note(state, NAMES[h.owner] + ": nothing in " + what + ".", h.owner);
    }

    // What a player can see, and nothing else: their own cards and discards,
    // the starter once cut, the cards played, the count, the scores and how
    // many cards the other player still holds. Never the other player's
    // hand or discards, nor the undealt cards.
    function viewFor(state, p) {
        const pg = state.peg;
        const other = 1 - p;
        return {
            phase: state.phase,
            isDealer: state.dealer === p,
            myScore: state.scores[p],
            theirScore: state.scores[other],
            hand: state.hands[p].slice(),                    // six while discarding, then the four kept
            myDiscards: state.discards[p] ? state.discards[p].slice() : null,
            starter: state.starter,
            held: pg ? pg.held[p].slice() : null,            // my cards not yet played
            theirHeldCount: pg ? pg.held[other].length : null,
            count: pg ? pg.count : 0,
            series: pg ? pg.series.map(s => s.c) : [],
            played: pg ? pg.played.map(s => ({ mine: s.p === p, c: s.c })) : [],
            myTurn: pg ? pg.turn === p : false
        };
    }

    const api = { WIN, NAMES, seeded, shuffled, newGame, deal, discard, legalPlays, play, startShow, nextShow, showing, viewFor };
    if (typeof module === "object" && module.exports) {
        module.exports = api;
    } else {
        root.Game = api;
    }
})(this);
