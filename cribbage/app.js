// app.js - draws the game and takes your taps. The rules are in rules.js
// and game.js; the computer's choices in opponent.js, which is handed only
// Game.viewFor(state, 1): what a player in its seat could see.

const SAVE_KEY = "cribbage-v1";
let delay = 700;   // ms before the computer plays, so you can follow it

const $ = id => document.getElementById(id);
const boardEl = $("board");
const theirHandEl = $("their-hand");
const myHandEl = $("my-hand");
const starterEl = $("starter");
const cribEl = $("crib");
const cribCaption = $("crib-caption");
const pileEl = $("pile");
const countEl = $("count");
const showEl = $("show");
const messageEl = $("message");
const actionBtn = $("action");
const newDialog = $("new-game");

let state = null;
let selected = [];    // cards chosen for the crib, before Throw
let timer = null;     // the computer's next play, when one is waiting


// --- Drawing cards ----------------------------------------------------------

function cardEl(c) {
    const el = document.createElement("div");
    el.className = "card" + (Rules.isRed(c) ? " red" : "");
    el.dataset.card = String(c);
    const r = Rules.RANK_NAMES[Rules.rank(c)];
    const s = Rules.SUIT_NAMES[Rules.suit(c)];
    el.setAttribute("aria-label", Rules.label(c));
    el.innerHTML = `<span class="corner"><span>${r}</span><span class="s">${s}</span></span><span class="pip">${s}</span>`;
    return el;
}

function backEl() {
    const el = document.createElement("div");
    el.className = "card back";
    el.setAttribute("aria-hidden", "true");
    return el;
}

function emptyEl() {
    const el = document.createElement("div");
    el.className = "card empty";
    return el;
}

// Low to high, so runs and pairs sit together.
function sorted(cards) {
    return cards.slice().sort((a, b) => Rules.rank(a) - Rules.rank(b) || Rules.suit(a) - Rules.suit(b));
}

// A card's name as text, red suits in red.
function cardText(c) {
    const t = Rules.label(c);
    return Rules.isRed(c) ? `<span class="red-text">${t}</span>` : t;
}


// --- The board: three rows of 40 holes each, out and back, then 121 ---------

const HOLE_X = i => 20 + i * 7.4 + Math.floor(i / 5) * 2.6;
const ROW_Y = { 0: [86, 74, 62], 1: [14, 26, 38] };   // y of each row: you below, the computer above
const pegEls = { 0: [], 1: [] };

function pegPos(n, p) {
    if (n <= 0) return [8, ROW_Y[p][0]];
    if (n >= 121) return [346, 50];
    const row = Math.floor((n - 1) / 40);
    let i = (n - 1) % 40;
    if (row === 1) i = 39 - i;   // the middle row runs back
    return [HOLE_X(i), ROW_Y[p][row]];
}

function buildBoard() {
    const ns = "http://www.w3.org/2000/svg";
    const add = (tag, attrs) => {
        const el = document.createElementNS(ns, tag);
        for (const k in attrs) el.setAttribute(k, attrs[k]);
        boardEl.appendChild(el);
        return el;
    };
    add("rect", { x: 1, y: 1, width: 358, height: 98, rx: 9, class: "wood" });
    for (const p of [0, 1]) {
        add("circle", { cx: 8, cy: ROW_Y[p][0], r: 2.2, class: "hole" });
        for (let n = 1; n <= 120; n++) {
            const [x, y] = pegPos(n, p);
            add("circle", { cx: x, cy: y, r: 1.5, class: "hole" });
        }
    }
    add("circle", { cx: 346, cy: 50, r: 2.6, class: "hole" });
    for (const p of [0, 1]) {
        const who = p === 0 ? "you" : "them";
        pegEls[p] = [
            add("circle", { r: 3.3, class: "peg back " + who }),
            add("circle", { r: 3.6, class: "peg " + who })
        ];
    }
}

function drawPegs() {
    for (const p of [0, 1]) {
        const [backPeg, frontPeg] = pegEls[p];
        const [bx, by] = pegPos(state.back[p], p);
        const [fx, fy] = pegPos(state.scores[p], p);
        backPeg.setAttribute("cx", bx); backPeg.setAttribute("cy", by);
        frontPeg.setAttribute("cx", fx); frontPeg.setAttribute("cy", fy);
        $("score-" + p).textContent = String(state.scores[p]);
        $("deal-" + p).hidden = state.phase === "cut" || state.dealer !== p;
    }
}


// --- Drawing the game -----------------------------------------------------------

function ownerName(p, what) {
    return (p === 0 ? "Your " : "Computer's ") + what;
}

function render() {
    const st = state;
    const pg = st.peg;
    const showing = st.show && st.show.step >= 0 && (st.phase === "show" || st.phase === "over");
    drawPegs();

    // The computer's cards: backs, face up once the hands are shown.
    theirHandEl.textContent = "";
    if (showing) {
        for (const c of sorted(st.hands[1])) theirHandEl.appendChild(cardEl(c));
    } else {
        let n = 0;
        if (st.phase === "discard") n = st.hands[1].length;
        else if (pg) n = pg.held[1].length;
        for (let i = 0; i < n; i++) theirHandEl.appendChild(backEl());
    }

    // Your cards.
    myHandEl.textContent = "";
    const myTurn = st.phase === "peg" && pg.turn === 0;
    const legal = myTurn ? Game.legalPlays(st, 0) : [];
    let mine = [];
    if (st.phase === "discard") mine = st.hands[0];
    else if (pg && !showing) mine = pg.held[0];
    else if (showing) mine = st.hands[0];
    for (const c of sorted(mine)) {
        const el = cardEl(c);
        if (st.phase === "discard" && selected.includes(c)) el.classList.add("selected");
        if (myTurn && !legal.includes(c)) el.classList.add("dim");
        myHandEl.appendChild(el);
    }
    myHandEl.classList.toggle("waiting", !(st.phase === "discard" && st.discards[0] === null) && !myTurn);

    // Starter: the deck until it is cut.
    starterEl.textContent = "";
    if (st.starter !== null && st.phase !== "cut") starterEl.appendChild(cardEl(st.starter));
    else if (st.phase === "discard") starterEl.appendChild(backEl());
    else starterEl.appendChild(emptyEl());

    // Crib, on the dealer's side of the table.
    cribEl.textContent = "";
    const inCrib = st.phase === "discard" ? (st.discards[0] ? 2 : 0) + (st.discards[1] ? 2 : 0) : st.crib.length;
    const cribShown = showing && st.show.step === 2;
    if (st.phase !== "cut" && !cribShown) for (let i = 0; i < Math.ceil(inCrib / 2) * 2 && i < 4; i++) cribEl.appendChild(backEl());
    if (st.phase !== "cut" && cribEl.children.length === 0) cribEl.appendChild(emptyEl());
    cribCaption.textContent = st.phase === "cut" ? "Crib" : ownerName(st.dealer, "crib");

    // Middle: the cards played since the count was 0, or the hand being counted.
    pileEl.textContent = "";
    pileEl.className = "";
    countEl.textContent = "";
    showEl.textContent = "";
    if (showing) {
        const h = Game.showing(st, st.show.step);
        pileEl.className = "counting";
        for (const c of sorted(h.cards)) pileEl.appendChild(cardEl(c));
        countEl.textContent = h.isCrib ? ownerName(h.owner, "crib") : ownerName(h.owner, "hand");
        drawCount(h);
    } else if (pg) {
        let series = pg.series;
        if (series.length === 0 && pg.prev && pg.prev.length > 0) {
            series = pg.prev;
            pileEl.className = "old";
        }
        for (const s of series) {
            const el = cardEl(s.c);
            el.classList.add(s.p === 0 ? "you" : "them");
            pileEl.appendChild(el);
        }
        countEl.textContent = "Count " + pg.count;
    }

    drawMessage();
    drawAction();
    schedule();
}

// The count of the hand being shown: each fifteen, pair and run, and the total.
function drawCount(h) {
    const score = Rules.scoreHand(h.cards, state.starter, h.isCrib);
    const rows = [];
    const groups = {};
    for (const it of score.items) {
        const key = it.kind === "run" ? "run" + it.points : it.kind;
        (groups[key] = groups[key] || []).push(it);
    }
    const order = ["fifteen", "pair", "run5", "run4", "run3", "flush", "nobs"];
    for (const key of order) {
        const g = groups[key];
        if (!g) continue;
        let name;
        if (key === "fifteen") name = g.length === 1 ? "Fifteen" : "Fifteens ×" + g.length;
        else if (key === "pair") name = g.length === 1 ? "Pair" : "Pairs ×" + g.length;
        else if (key.startsWith("run")) name = "Run of " + key.slice(3) + (g.length > 1 ? " ×" + g.length : "");
        else if (key === "flush") name = "Flush";
        else name = "Nobs";
        const combos = g.map(it => sorted(it.cards).map(cardText).join(" ")).join(" · ");
        const pts = g.reduce((a, it) => a + it.points, 0);
        rows.push(`<div class="row"><span class="what">${name}: ${combos}</span><span class="pts">${pts}</span></div>`);
    }
    if (rows.length === 0) rows.push(`<div class="row"><span class="what">Nothing</span><span class="pts">0</span></div>`);
    rows.push(`<div class="row total"><span class="what">Total</span><span class="pts">${score.total}</span></div>`);
    showEl.innerHTML = rows.join("");
}

// The last few things that happened, newest last.
function drawMessage() {
    const log = state.log.slice(-3);
    messageEl.innerHTML = log.map((l, i) => {
        const cls = state.phase === "over" && i === log.length - 1 ? "win" : (i < log.length - 1 ? "old" : "");
        return `<div class="${cls}">${escapeHtml(l.text)}</div>`;
    }).join("");
}

function escapeHtml(t) {
    return t.replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
}

function drawAction() {
    const st = state;
    actionBtn.hidden = false;
    actionBtn.disabled = false;
    if (st.phase === "cut") {
        actionBtn.textContent = "Deal";
    } else if (st.phase === "discard") {
        const whose = st.dealer === 0 ? "your crib" : "the computer's crib";
        actionBtn.textContent = selected.length === 2 ? "Throw to " + whose : "Choose 2 for " + whose;
        actionBtn.disabled = selected.length !== 2;
    } else if (st.phase === "peg") {
        actionBtn.textContent = st.peg.turn === 0 ? "Your turn: tap a card" : "Computer's turn";
        actionBtn.disabled = true;
    } else if (st.phase === "show") {
        actionBtn.textContent = st.show.step === 2 ? "Next hand" : "Next";
    } else {
        actionBtn.textContent = "New game";
    }
}


// --- Moves -------------------------------------------------------------------------

function act() {
    const st = state;
    if (st.phase === "cut") {
        Game.deal(st);
    } else if (st.phase === "discard") {
        if (selected.length !== 2) return;
        // The computer throws first, from its own view; then yours.
        if (st.discards[1] === null) Game.discard(st, 1, Opponent.chooseDiscard(Game.viewFor(st, 1)));
        Game.discard(st, 0, selected);
        selected = [];
    } else if (st.phase === "show") {
        Game.nextShow(st);
    } else if (st.phase === "over") {
        startNewGame();
        return;
    } else {
        return;
    }
    save();
    render();
}

function tapCard(c) {
    const st = state;
    if (st.phase === "discard" && st.discards[0] === null) {
        if (selected.includes(c)) selected = selected.filter(x => x !== c);
        else if (selected.length < 2) selected.push(c);
        render();
    } else if (st.phase === "peg" && st.peg.turn === 0 && Game.legalPlays(st, 0).includes(c)) {
        Game.play(st, 0, c);
        save();
        render();
    }
}

// When it's the computer's turn to peg, it plays after a short pause.
function schedule() {
    if (timer || state.phase !== "peg" || state.peg.turn !== 1) return;
    timer = setTimeout(() => {
        timer = null;
        if (state.phase !== "peg" || state.peg.turn !== 1) return;
        Game.play(state, 1, Opponent.choosePlay(Game.viewFor(state, 1)));
        save();
        render();
    }, delay);
}

function startNewGame() {
    if (timer) { clearTimeout(timer); timer = null; }
    state = Game.newGame();
    selected = [];
    save();
    render();
}

function askNewGame() {
    if (state.phase === "over" || (state.phase === "cut" && state.hand === 0)) {
        startNewGame();
        return;
    }
    newDialog.returnValue = "";
    newDialog.showModal();
}

newDialog.addEventListener("close", () => {
    if (newDialog.returnValue === "new") startNewGame();
});


// --- Saving: after every move, so closing the app loses nothing -------------------

function save() {
    try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (e) {
        // Storage full or blocked: play on without saving.
    }
}

function load() {
    try {
        const s = JSON.parse(localStorage.getItem(SAVE_KEY));
        if (s && s.v === 1 && ["cut", "discard", "peg", "show", "over"].includes(s.phase)
            && Array.isArray(s.scores) && s.scores.length === 2 && Array.isArray(s.log)) {
            state = s;
            return true;
        }
    } catch (e) {
        // Missing or damaged: start a new game.
    }
    return false;
}


myHandEl.addEventListener("click", event => {
    const el = event.target.closest(".card");
    if (el && el.dataset.card !== undefined) tapCard(Number(el.dataset.card));
});
actionBtn.addEventListener("click", act);
$("new").addEventListener("click", askNewGame);

buildBoard();
if (!load()) {
    state = Game.newGame();
    save();
}
render();
