// app.js - draws the board, takes input, pencil marks, undo, check, new game, saving.
// Uses rowOf, colOf, sameGroup, candidates, findConflicts, solution and generate from solver.js, loaded first.

const SAVE_KEY = "sudoku-v1";
const MAX_UNDO = 500;

const boardEl = document.getElementById("board");
const padEl = document.getElementById("pad");
const messageEl = document.getElementById("message");
const undoBtn = document.getElementById("undo");
const pencilBtn = document.getElementById("pencil");
const newBtn = document.getElementById("new");
const checkBtn = document.getElementById("check");
const newDialog = document.getElementById("new-game");

// The game. Each is an array of 81, in board order.
let puzzle = [];   // the puzzle's own digits (0 = empty); these can't be changed
let grid = [];     // the digits on the board now, puzzle digits included
let marks = [];    // pencil marks: bit d is set when digit d is marked (e.g. 1 and 3 -> 0b1010)
let history = [];  // earlier states, for undo: { grid, marks }

let selected = -1;     // the selected cell, -1 for none
let pencil = false;    // true while the Pencil button is on
const cells = [];      // the 81 cell elements
const digitBtns = [];  // pad buttons for digits 1-9, at index 1-9
const leftEls = [];    // the small "how many left" number on each

// Help: the cells found wrong at the last tap, and its message.
// Both clear at the next change to the board, so a mark never goes stale.
let wrong = new Set();
let checkNote = "";
let answer = null;     // the puzzle's solution, worked out at the first Help tap
let answerOf = "";     // which puzzle that answer belongs to

// Shown only when the puzzle is solved: time played, hints, wrong digits placed.
// null for a game saved before these were kept: it just says "Solved!".
let stats = null;      // { ms, hints, wrong }
let clockFrom = 0;     // when the time was last added up
let clockOn = false;   // false while solved or in the background


// Build the 81 cell elements once.
function buildBoard() {
    for (let i = 0; i < 81; i++) {
        const cell = document.createElement("div");
        cell.className = "cell";
        cell.setAttribute("role", "gridcell");
        const r = rowOf(i);
        const c = colOf(i);
        if (c === 2 || c === 5) cell.classList.add("box-right");
        if (r === 2 || r === 5) cell.classList.add("box-bottom");
        if (c === 8) cell.classList.add("last-col");
        if (r === 8) cell.classList.add("last-row");
        cell.addEventListener("click", () => select(i));
        boardEl.appendChild(cell);
        cells.push(cell);
    }
}


// Give each digit button a small corner number: how many of it are left to place.
function buildPad() {
    for (let d = 1; d <= 9; d++) {
        const button = padEl.querySelector(`button[data-digit="${d}"]`);
        const left = document.createElement("span");
        left.className = "left";
        left.setAttribute("aria-hidden", "true");
        button.appendChild(left);
        digitBtns[d] = button;
        leftEls[d] = left;
    }
}


// Show a cell's pencil marks as a small 3 x 3 grid of digits.
function drawMarks(cell, bits) {
    cell.textContent = "";
    const box = document.createElement("div");
    box.className = "marks";
    for (let d = 1; d <= 9; d++) {
        const span = document.createElement("span");
        span.textContent = bits & (1 << d) ? String(d) : "";
        box.appendChild(span);
    }
    cell.appendChild(box);
}


function isSolved() {
    return !grid.includes(0) && findConflicts(grid).length === 0;
}


// Add the time played since the last call, then run or stop the clock.
function tick() {
    const now = performance.now();
    if (stats && clockOn) stats.ms += now - clockFrom;
    clockFrom = now;
    clockOn = !document.hidden && !isSolved();
}


// "Solved in 6:12, 2 hints, 1 wrong."
function solvedNote() {
    if (!stats) return "Solved!";
    const total = Math.floor(stats.ms / 1000);
    const h = Math.floor(total / 3600);
    const m = Math.floor(total / 60) % 60;
    const two = n => String(n).padStart(2, "0");
    const time = (h > 0 ? h + ":" + two(m) : m) + ":" + two(total % 60);
    return `Solved in ${time}, ${stats.hints} hint${stats.hints === 1 ? "" : "s"}, ${stats.wrong} wrong.`;
}


// Redraw everything from the game state.
function render() {
    const conflicts = new Set(findConflicts(grid));
    const selectedDigit = selected >= 0 ? grid[selected] : 0;
    for (let i = 0; i < 81; i++) {
        const cell = cells[i];
        if (grid[i] !== 0) {
            cell.textContent = String(grid[i]);
        } else if (marks[i] !== 0) {
            drawMarks(cell, marks[i]);
        } else {
            cell.textContent = "";
        }
        cell.classList.toggle("given", puzzle[i] !== 0);
        cell.classList.toggle("selected", i === selected);
        cell.classList.toggle("same", selectedDigit !== 0 && grid[i] === selectedDigit);
        cell.classList.toggle("conflict", conflicts.has(i));
        cell.classList.toggle("wrong", wrong.has(i));
    }
    // Digits left to place. Wrong digits count too: counting only right ones
    // would give mistakes away. A digit with all 9 on the board is switched off.
    const count = new Array(10).fill(0);
    for (const d of grid) count[d]++;
    for (let d = 1; d <= 9; d++) {
        const left = Math.max(0, 9 - count[d]);
        leftEls[d].textContent = left > 0 ? String(left) : "";
        digitBtns[d].disabled = left === 0;
        digitBtns[d].setAttribute("aria-label", left > 0 ? `${d}, ${left} left` : `${d}, all placed`);
    }
    const solved = !grid.includes(0) && conflicts.size === 0;
    messageEl.textContent = solved ? solvedNote() : checkNote;
    messageEl.classList.toggle("bad", !solved && wrong.size > 0);
    undoBtn.disabled = history.length === 0;
    pencilBtn.setAttribute("aria-pressed", String(pencil));
    pencilBtn.classList.toggle("on", pencil);
}


// Remember the current state, so the change about to happen can be undone.
function snapshot() {
    history.push({ grid: grid.slice(), marks: marks.slice() });
    if (history.length > MAX_UNDO) {
        history.shift();
    }
}


// Forget the last Help tap's marks and message (the board is about to change).
function clearCheck() {
    wrong = new Set();
    checkNote = "";
}


// The puzzle's solution, worked out once per puzzle (null for a damaged one).
// A puzzle has exactly one solution, so solving it again gives the answer.
function findAnswer() {
    const key = puzzle.join("");
    if (answerOf !== key) {
        answer = solution(puzzle);
        answerOf = key;
    }
    return answer;
}


// The Help button. With wrong digits on the board, mark them (amber).
// With none, place one correct digit as a hint. It never shows anything
// before it is tapped, so the button can't give a mistake away.
function check() {
    findAnswer();
    wrong = new Set();
    if (!answer) {
        checkNote = "Can't check this puzzle.";
    } else {
        for (let i = 0; i < 81; i++) {
            if (puzzle[i] === 0 && grid[i] !== 0 && grid[i] !== answer[i]) {
                wrong.add(i);
            }
        }
        if (wrong.size > 0) {
            checkNote = wrong.size + " wrong.";
        } else if (grid.includes(0)) {
            hint();
            return;
        }
    }
    render();
}


// Place one correct digit, as if entered: it can be undone, and it clears
// that digit's pencil marks nearby. Chooses an empty cell with the fewest
// digits that fit (often only one), so the hint is one that could be worked
// out from the board; ties are broken at random.
function hint() {
    let best = [];
    let fewest = 10;
    for (let i = 0; i < 81; i++) {
        if (grid[i] === 0) {
            const n = candidates(grid, i).length;
            if (n < fewest) {
                fewest = n;
                best = [i];
            } else if (n === fewest) {
                best.push(i);
            }
        }
    }
    const i = best[Math.floor(Math.random() * best.length)];
    const pencilWas = pencil;
    pencil = false;   // place a digit, not a mark
    selected = i;     // the blue selection shows where the hint went
    if (stats) stats.hints++;
    enter(answer[i]);
    pencil = pencilWas;
    checkNote = "Hint.";
    render();
}


function undo() {
    const last = history.pop();
    if (last) {
        clearCheck();
        grid = last.grid;
        marks = last.marks;
        save();
        render();
    }
}


function select(i) {
    selected = i;
    render();
}


// A pad tap: digit 1-9, or 0 for Erase.
function enter(digit) {
    if (selected < 0 || puzzle[selected] !== 0) {
        return;  // nothing selected, or a puzzle digit
    }
    const i = selected;
    const before = grid[i] + "," + marks[i];
    const peerMarksBefore = marks.join();
    snapshot();

    if (digit === 0) {
        // Erase: the digit first; if there is none, the pencil marks.
        if (grid[i] !== 0) {
            grid[i] = 0;
        } else {
            marks[i] = 0;
        }
    } else if (pencil) {
        if (grid[i] === 0) {
            marks[i] = marks[i] ^ (1 << digit);  // flip that one mark
        }
    } else if (grid[i] === digit) {
        grid[i] = 0;  // tapping the same digit again takes it out
    } else {
        grid[i] = digit;
        // Counted silently, and kept after an undo; told only once solved.
        if (stats && findAnswer() && digit !== answer[i]) stats.wrong++;
        // Clear this digit's pencil marks from the cell's row, column and box.
        for (let j = 0; j < 81; j++) {
            if (sameGroup(i, j)) {
                marks[j] = marks[j] & ~(1 << digit);
            }
        }
    }

    if (grid[i] + "," + marks[i] === before && marks.join() === peerMarksBefore) {
        history.pop();  // nothing changed: don't keep an empty undo step
        return;
    }
    clearCheck();
    save();
    render();
}


function togglePencil() {
    pencil = !pencil;
    render();
}


// The New button: a panel offers Short or Full (and Cancel). It also
// warns when a game under way would be lost.
function askNewGame() {
    const playing = grid.some((d, i) => d !== 0 && puzzle[i] === 0) || marks.some(m => m !== 0);
    const solved = isSolved();
    document.getElementById("new-lost").hidden = !(playing && !solved);
    newDialog.returnValue = "";
    newDialog.showModal();
}

newDialog.addEventListener("close", () => {
    if (newDialog.returnValue === "quick" || newDialog.returnValue === "normal") {
        newGame(newDialog.returnValue === "quick");
    }
});


// Start a new puzzle. Quick (labelled Short) adds two of each digit as givens, checked to
// need only easy steps, for a short game.
function newGame(quick) {
    messageEl.textContent = "New puzzle…";
    newBtn.disabled = true;
    // Let the browser show the message before the (short) work of generating.
    setTimeout(() => {
        const made = generate();
        puzzle = quick ? makeQuick(made.puzzle, made.solution) : made.puzzle;
        grid = puzzle.slice();
        marks = new Array(81).fill(0);
        history = [];
        selected = -1;
        clearCheck();
        stats = { ms: 0, hints: 0, wrong: 0 };
        clockOn = false;  // the time so far was the old game's
        newBtn.disabled = false;
        save();
        render();
    }, 30);
}


// Keep the game on the phone, so closing the app or reloading loses nothing.
function save() {
    tick();
    try {
        localStorage.setItem(SAVE_KEY, JSON.stringify({ puzzle, grid, marks, history, stats }));
    } catch (e) {
        // Storage full or blocked (some private modes): play on without saving.
    }
}


// Load the saved game. Returns false if there is none or it looks wrong.
function load() {
    try {
        const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
        if (saved && saved.puzzle.length === 81 && saved.grid.length === 81 && saved.marks.length === 81) {
            puzzle = saved.puzzle;
            grid = saved.grid;
            marks = saved.marks;
            history = Array.isArray(saved.history) ? saved.history : [];
            const s = saved.stats;
            stats = s && [s.ms, s.hints, s.wrong].every(Number.isFinite) ? s : null;
            return true;
        }
    } catch (e) {
        // Missing or damaged: fall through and start a new game.
    }
    return false;
}


// Stop the clock in the background and keep the time, as phones often close
// background apps. Another tab may have saved a newer game since: leave that.
document.addEventListener("visibilitychange", () => {
    tick();
    if (!document.hidden || !stats) return;
    try {
        const saved = JSON.parse(localStorage.getItem(SAVE_KEY));
        if (saved.puzzle.join() === puzzle.join() && saved.grid.join() === grid.join()
            && saved.marks.join() === marks.join()) {
            save();
        }
    } catch (e) {
        // Nothing saved, or storage blocked: nothing to keep.
    }
});


padEl.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (button && !button.disabled) {
        enter(Number(button.dataset.digit));
    }
});
undoBtn.addEventListener("click", undo);
pencilBtn.addEventListener("click", togglePencil);
checkBtn.addEventListener("click", check);
newBtn.addEventListener("click", askNewGame);


// Keyboard, for a computer: digits, Backspace/Delete, arrows, P = pencil, C = help, Ctrl+Z = undo.
document.addEventListener("keydown", event => {
    if (document.querySelector("dialog[open]")) {
        return;  // a panel is showing: leave the board alone
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        undo();
        event.preventDefault();
    } else if (event.key >= "1" && event.key <= "9") {
        if (!digitBtns[Number(event.key)].disabled) {
            enter(Number(event.key));
        }
    } else if (event.key === "Backspace" || event.key === "Delete" || event.key === "0") {
        enter(0);
    } else if (event.key.toLowerCase() === "p") {
        togglePencil();
    } else if (event.key.toLowerCase() === "c" && !event.ctrlKey && !event.metaKey) {
        check();
    } else if (event.key.startsWith("Arrow")) {
        let r = selected < 0 ? 0 : rowOf(selected);
        let c = selected < 0 ? 0 : colOf(selected);
        if (event.key === "ArrowUp") r = (r + 8) % 9;
        if (event.key === "ArrowDown") r = (r + 1) % 9;
        if (event.key === "ArrowLeft") c = (c + 8) % 9;
        if (event.key === "ArrowRight") c = (c + 1) % 9;
        select(r * 9 + c);
        event.preventDefault();
    }
});


// --- Install button ---------------------------------------------------------
// Chrome and Edge (Android included) hand the page a "beforeinstallprompt"
// event: keeping it lets the Install button open the browser's own install
// dialog. iPhone and Firefox have no such event, so the button shows steps.
const installBtn = document.getElementById("install");
const installHelp = document.getElementById("install-help");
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


// --- Feedback link ----------------------------------------------------------
// An open game plays on without a connection, but the feedback page needs one.
const feedbackLink = document.getElementById("feedback");

function showFeedback() {
    feedbackLink.hidden = !navigator.onLine;
}

window.addEventListener("online", showFeedback);
window.addEventListener("offline", showFeedback);
showFeedback();


buildBoard();
buildPad();
if (load()) {
    tick();
    render();
} else {
    puzzle = generate().puzzle;
    grid = puzzle.slice();
    marks = new Array(81).fill(0);
    stats = { ms: 0, hints: 0, wrong: 0 };
    save();
    render();
}
