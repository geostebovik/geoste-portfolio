// app.js - draws the game and takes your taps. The rules are in rules.js
// and game.js; the computer's choices in opponent.js, which is handed only
// Game.viewFor(state, 1): what a player in its seat could see.

const SAVE_KEY = "cribbage-v1";
const GAMES_KEY = "cribbage-games-v1";   // finished games, for the trend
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
const pegs = { 0: [], 1: [] };   // each side's rear peg, then its front one: { el, at, from, to, start, ms }
let pegFrame = null;
const stillPegs = window.matchMedia("(prefers-reduced-motion: reduce)");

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
        pegs[p] = ["peg back ", "peg "].map(cls => ({ el: add("circle", { r: 3.5, class: cls + who }), at: null, to: null }));
    }
}

// Put a peg at a point on the track; a fraction is part-way to the next hole.
function placePeg(peg, p, at) {
    const n = Math.floor(at), f = at - n;
    const [x, y] = pegPos(n, p), [x2, y2] = pegPos(Math.min(n + 1, 121), p);
    peg.at = at;
    peg.el.setAttribute("cx", x + (x2 - x) * f);
    peg.el.setAttribute("cy", y + (y2 - y) * f);
}

// Points scored: the rear peg walks past the front one to the new score, as
// on a real board. Two scores at once move both pegs. A new or reopened game,
// or a phone set to reduce motion, puts them straight in place.
function movePegs(p, back, front) {
    const [rear, lead] = pegs[p];
    if (rear.to === back && lead.to === front) return;
    if (lead.to === null || front <= lead.to || stillPegs.matches) {
        [[rear, back], [lead, front]].forEach(([peg, n]) => { peg.to = n; peg.start = null; placePeg(peg, p, n); });
        return;
    }
    if (back === lead.to) {   // the usual case: they change places
        pegs[p] = [lead, rear];
        lead.el.classList.add("back");
        rear.el.classList.remove("back");
        boardEl.appendChild(rear.el);   // the moving peg passes on top
        walk(rear, front);
    } else {
        walk(rear, back);
        walk(lead, front);
    }
}

function walk(peg, to) {
    if (peg.to === to) return;
    peg.from = peg.at;
    peg.to = to;
    peg.start = performance.now();
    peg.ms = Math.min(1100, Math.max(400, (to - peg.from) * 80));
    if (pegFrame === null) pegFrame = requestAnimationFrame(stepPegs);
}

function stepPegs(now) {
    pegFrame = null;
    for (const p of [0, 1]) {
        for (const peg of pegs[p]) {
            if (peg.start === null || peg.start === undefined) continue;
            const t = Math.min(1, Math.max(0, (now - peg.start) / peg.ms));
            const at = peg.from + (peg.to - peg.from) * t;
            const n = Math.floor(at), f = at - n;
            placePeg(peg, p, t === 1 ? peg.to : n + f * f * (3 - 2 * f));   // settles a little at each hole
            if (t === 1) peg.start = null;
            else if (pegFrame === null) pegFrame = requestAnimationFrame(stepPegs);
        }
    }
}

function drawPegs() {
    for (const p of [0, 1]) {
        movePegs(p, state.back[p], state.scores[p]);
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

// The coach, after the crib is counted: your throw beside the best one.
function reviewHtml(g) {
    const two = cards => sorted(cards).map(cardText).join(" ");
    const pts = n => n.toFixed(1) + (n === 1 ? " point" : " points");
    if (g.verdict === "none") {
        return `<div class="old">Your throw: ${two(g.threw)}</div>`
            + `<div class="old">Not graded: this near the end, the score can change the right throw.</div>`;
    }
    if (g.verdict === "best") return `<div>Your throw: ${two(g.threw)}</div><div class="win">The best throw</div>`;
    if (g.verdict === "close") {
        return `<div>Your throw: ${two(g.threw)}</div><div class="win">A good throw</div>`
            + `<div class="old">${two(g.best)} is too close to call</div>`;
    }
    return `<div>Your throw: ${two(g.threw)}, worth ${g.worth.toFixed(1)}</div>`
        + `<div>Best: ${two(g.best)}, worth ${g.bestWorth.toFixed(1)}</div>`
        + `<div class="cost">Cost: ${pts(g.cost)} on average</div>`;
}

// This hand's grade, if it was thrown with the coach watching.
function handGrade() {
    const g = state.coach && state.coach.grades[state.coach.grades.length - 1];
    return g && g.hand === state.hand ? g : null;
}

// The last few things that happened, newest last.
function drawMessage() {
    if (state.phase === "show" && state.show.step === 2 && handGrade()) {
        messageEl.innerHTML = reviewHtml(handGrade());
        return;
    }
    // At the end, your throws take the place of the oldest line.
    const lost = state.phase === "over" && state.coach ? Coach.mean(Coach.costs(state.coach.grades)) : null;
    const log = state.log.slice(lost === null ? -3 : -2);
    messageEl.innerHTML = log.map((l, i) => {
        const cls = state.phase === "over" && i === log.length - 1 ? "win" : (i < log.length - 1 ? "old" : "");
        return `<div class="${cls}">${escapeHtml(l.text)}</div>`;
    }).join("");
    if (lost !== null) messageEl.innerHTML += `<div>Your throws: ${lost.toFixed(2)} points lost a throw</div>`;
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
        if (!st.coach) st.coach = { id: Date.now(), grades: [] };
        const grade = Coach.gradeThrow(Game.viewFor(st, 0), selected);
        grade.hand = st.hand;
        st.coach.grades.push(grade);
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
    if (state.phase === "over") recordGame();
    try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    } catch (e) {
        // Storage full or blocked: play on without saving.
    }
}

function loadGames() {
    try {
        const g = JSON.parse(localStorage.getItem(GAMES_KEY));
        if (Array.isArray(g)) return g.filter(x => x && Array.isArray(x.costs));
    } catch (e) {
        // Missing or damaged: start the list again.
    }
    return [];
}

// A finished game joins the trend; addGame ignores one already there.
function recordGame() {
    if (!state.coach) return;
    const game = { id: state.coach.id, won: state.winner === 0, costs: Coach.costs(state.coach.grades) };
    try {
        localStorage.setItem(GAMES_KEY, JSON.stringify(Coach.addGame(loadGames(), game)));
    } catch (e) {
        // Storage full or blocked: this game is left out.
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


// --- The trend panel ---------------------------------------------------------

function drawTrend() {
    const games = loadGames();
    const t = Coach.trend(games);
    const chart = $("trend-chart");
    chart.textContent = "";
    $("trend-detail").textContent = "";
    if (t.games === 0) {
        $("trend-text").textContent = "Finish a game to start your trend.";
        return;
    }
    const n = Math.min(10, t.games);
    let text = (n === 1 ? "Last game: " : "Last " + n + " games: ") + t.last.toFixed(2) + " points lost a throw.";
    if (t.change) {
        text += " The 10 before: " + t.before.toFixed(2) + ". ";
        text += t.change === "better" ? "You're throwing better."
            : t.change === "worse" ? "You're losing more than before."
            : "Too close to call a change.";
    } else {
        text += " After 20 games, this compares your last 10 with the 10 before.";
    }
    $("trend-text").textContent = text;

    // The last 20 games, oldest on the left. Tap a bar for its numbers.
    const shown = games.filter(g => g.costs.length > 0).slice(-20);
    const avg = shown.map(g => Coach.mean(g.costs));
    const top = Math.max(1, Math.ceil(Math.max(...avg)));
    const y = v => 112 - v / top * 100;
    const slot = 296 / 20;
    let svg = `<svg viewBox="0 0 320 130" role="group" aria-label="Points lost per throw, last ${shown.length} games">`;
    for (const v of [0, top / 2, top]) {
        svg += `<line x1="24" x2="320" y1="${y(v)}" y2="${y(v)}"/><text x="18" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
    }
    shown.forEach((g, i) => {
        const x = 24 + i * slot, h = Math.max(2, 112 - y(avg[i])), r = Math.min(3, h);
        svg += `<g data-i="${i}" tabindex="0" role="button" aria-label="Game ${i + 1}: ${avg[i].toFixed(2)}">`
            + `<path class="bar" d="M${x + 2} 112v${-(h - r)}q0 ${-r} ${r} ${-r}h${slot - 4 - 2 * r}q${r} 0 ${r} ${r}v${h - r}z"/>`
            + `<rect class="hit" x="${x}" y="8" width="${slot}" height="108"/></g>`;
    });
    chart.innerHTML = svg + `<text x="24" y="127">Older</text><text x="320" y="127" text-anchor="end">Newer</text></svg>`;
    const pick = el => {
        if (!el) return;
        for (const g of chart.querySelectorAll("g")) g.classList.toggle("on", g === el);
        const i = Number(el.dataset.i), c = shown[i].costs, back = shown.length - 1 - i;
        $("trend-detail").textContent = (back === 0 ? "Latest game" : back === 1 ? "1 game ago" : back + " games ago")
            + ": " + avg[i].toFixed(2) + " a throw; " + c.filter(x => x > 0).length + " of " + c.length + " cost points";
    };
    chart.onclick = chart.onpointerover = chart.onfocusin = e => pick(e.target.closest("g"));
    pick(chart.querySelector("g:last-of-type"));
}

$("trend").addEventListener("click", () => {
    drawTrend();
    $("trend-panel").showModal();
});


// --- Install button ---------------------------------------------------------
// Chrome and Edge (Android included) hand the page a "beforeinstallprompt"
// event: keeping it lets the Install button open the browser's own install
// dialog. iPhone and Firefox have no such event, so the button shows steps.
const installBtn = $("install");
const installHelp = $("install-help");
let installPrompt = null;

const installed = window.matchMedia("(display-mode: standalone)").matches
    || window.navigator.standalone === true;  // iPhone's own flag
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);  // iPad in desktop mode

if (!installed) {
    installBtn.hidden = false;
    installHelp.classList.toggle("ios", isIOS);
}

window.addEventListener("beforeinstallprompt", event => {
    event.preventDefault();  // no browser banner; our button offers it instead
    installPrompt = event;
});

window.addEventListener("appinstalled", () => {
    installBtn.hidden = true;
    installPrompt = null;
});

installBtn.addEventListener("click", async () => {
    if (installPrompt) {
        try {
            await installPrompt.prompt();  // a refusal arrives here, so wait for it
            await installPrompt.userChoice;
            installPrompt = null;  // each event can be used once
            return;
        } catch (e) {
            // The browser refused (e.g. not a real tap): show the steps instead.
        }
    }
    installHelp.showModal();
});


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
