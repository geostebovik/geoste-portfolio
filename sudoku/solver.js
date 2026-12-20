// solver.js - the Sudoku board, the rule check and the solver.
//
// The board is one array of 81 numbers, read row by row like a book:
// cells 0-8 are the top row, 9-17 the second row, and so on.
// 0 means an empty cell.

// A well-known puzzle, written as 81 characters, one per cell.
const PUZZLE =
    "530070000" +
    "600195000" +
    "098000060" +
    "800060003" +
    "400803001" +
    "700020006" +
    "060000280" +
    "000419005" +
    "000080079";


// Turn the 81-character string into an array of 81 numbers.
function parse(text) {
    const grid = [];
    for (const ch of text) {
        grid.push(Number(ch));
    }
    return grid;
}


// Which row (0-8) cell i is in.
function rowOf(i) {
    return Math.floor(i / 9);
}


// Which column (0-8) cell i is in.
function colOf(i) {
    return i % 9;
}


// Which 3x3 box (0-8) cell i is in. Boxes are numbered like the cells:
// 0 1 2 across the top, 3 4 5 in the middle, 6 7 8 at the bottom.
function boxOf(i) {
    return Math.floor(rowOf(i) / 3) * 3 + Math.floor(colOf(i) / 3);
}


// Print the board with lines between the 3x3 boxes. Empty cells print as '.'.
function show(grid) {
    for (let r = 0; r < 9; r++) {
        if (r === 3 || r === 6) {
            console.log("------+-------+------");
        }
        let line = "";
        for (let c = 0; c < 9; c++) {
            if (c === 3 || c === 6) {
                line = line + "| ";
            }
            const value = grid[r * 9 + c];
            if (value === 0) {
                line = line + ". ";
            } else {
                line = line + String(value) + " ";
            }
        }
        console.log(line.trimEnd());
    }
}


// True if cells i and j share a row, a column or a box.
function sameGroup(i, j) {
    return rowOf(i) === rowOf(j) || colOf(i) === colOf(j) || boxOf(i) === boxOf(j);
}


// True if digit can go in cell i without repeating in its row, column or box.
// Cell i itself is skipped, so this also checks a digit that is already there.
function canPlace(grid, i, digit) {
    for (let j = 0; j < 81; j++) {
        if (j !== i && grid[j] === digit && sameGroup(i, j)) {
            return false;
        }
    }
    return true;
}


// The digits (1-9) that could go in cell i, given its row, column and box.
function candidates(grid, i) {
    const used = new Array(10).fill(false);
    for (let j = 0; j < 81; j++) {
        if (j !== i && grid[j] !== 0 && sameGroup(i, j)) {
            used[grid[j]] = true;
        }
    }
    const fit = [];
    for (let digit = 1; digit < 10; digit++) {
        if (!used[digit]) {
            fit.push(digit);
        }
    }
    return fit;
}


// List every filled cell whose digit repeats somewhere in its row, column or box.
// The app will use this to colour clashing cells red.
function findConflicts(grid) {
    const bad = [];
    for (let i = 0; i < 81; i++) {
        if (grid[i] !== 0 && !canPlace(grid, i, grid[i])) {
            bad.push(i);
        }
    }
    return bad;
}


// Fill the empty cells in place by trial and error (backtracking).
// Returns true when the board is full, false if this path is a dead end.
function solve(grid) {
    if (!grid.includes(0)) {
        return true;
    }
    const i = grid.indexOf(0);  // the first empty cell
    for (let digit = 1; digit < 10; digit++) {
        if (canPlace(grid, i, digit)) {
            grid[i] = digit;
            if (solve(grid)) {
                return true;
            }
            grid[i] = 0;  // dead end: undo and try the next digit
        }
    }
    return false;
}


// Count the ways the board can be finished, stopping once limit is reached.
// With limit=2 the answer is 0 (impossible), 1 (a proper puzzle) or 2 (two or more).
// The board is left as it was found.
// It assumes the board has no conflicts yet: check findConflicts first.
// It works on the empty cell with the fewest digits that fit, which cuts
// the search from seconds to milliseconds on sparse puzzles.
function countSolutions(grid, limit) {
    let i = -1;
    let choices = null;
    for (let j = 0; j < 81; j++) {
        if (grid[j] === 0) {
            const fit = candidates(grid, j);
            if (choices === null || fit.length < choices.length) {
                i = j;
                choices = fit;
                if (fit.length <= 1) {
                    break;  // can't do better than 0 or 1
                }
            }
        }
    }
    if (i === -1) {
        return 1;  // no empty cell: the board is a solution
    }
    let total = 0;
    for (const digit of choices) {
        grid[i] = digit;
        total = total + countSolutions(grid, limit);
        grid[i] = 0;  // always undo, so the next digit starts clean
        if (total >= limit) {
            break;
        }
    }
    return total;
}


// The board's solution as a new array, or null if it has none (or clashes).
// Same fewest-choices search as countSolutions, so it stays fast on hard
// puzzles; the plain solve above can take seconds on some.
function solution(grid) {
    if (findConflicts(grid).length > 0) {
        return null;  // clashing digits: the search would never finish
    }
    const work = grid.slice();
    function fill() {
        let i = -1;
        let choices = null;
        for (let j = 0; j < 81; j++) {
            if (work[j] === 0) {
                const fit = candidates(work, j);
                if (choices === null || fit.length < choices.length) {
                    i = j;
                    choices = fit;
                    if (fit.length <= 1) {
                        break;
                    }
                }
            }
        }
        if (i === -1) {
            return true;  // no empty cell left: solved
        }
        for (const digit of choices) {
            work[i] = digit;
            if (fill()) {
                return true;
            }
        }
        work[i] = 0;
        return false;
    }
    return fill() ? work : null;
}


// Return a copy of list in random order (Fisher-Yates shuffle).
function shuffled(list) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}


// Like solve, but tries the digits in a random order, so an empty board
// comes out as a different full board each time.
function fillRandom(grid) {
    const i = grid.indexOf(0);
    if (i === -1) {
        return true;
    }
    for (const digit of shuffled([1, 2, 3, 4, 5, 6, 7, 8, 9])) {
        if (canPlace(grid, i, digit)) {
            grid[i] = digit;
            if (fillRandom(grid)) {
                return true;
            }
            grid[i] = 0;
        }
    }
    return false;
}


// Make a new puzzle with exactly one solution.
// Start from a random full board, then empty cells in random order,
// putting a digit back whenever removing it would allow a second solution.
// Returns { puzzle, solution }, both arrays of 81 numbers.
function generate() {
    const solution = new Array(81).fill(0);
    fillRandom(solution);
    const puzzle = solution.slice();
    for (const i of shuffled([...Array(81).keys()])) {
        const digit = puzzle[i];
        puzzle[i] = 0;
        if (countSolutions(puzzle, 2) !== 1) {
            puzzle[i] = digit;  // needed: put it back
        }
    }
    return { puzzle, solution };
}


// The 27 groups (9 rows, 9 columns, 9 boxes), each a list of 9 cell numbers.
const GROUPS = [];
for (let k = 0; k < 9; k++) {
    GROUPS.push([...Array(81).keys()].filter(i => rowOf(i) === k));
    GROUPS.push([...Array(81).keys()].filter(i => colOf(i) === k));
    GROUPS.push([...Array(81).keys()].filter(i => boxOf(i) === k));
}


// Can the puzzle be finished with the two easy steps alone, never getting stuck?
//   - a cell where only one digit fits;
//   - a row, column or box where a digit has only one place left.
function easySteps(grid) {
    const g = grid.slice();
    let progress = true;
    while (progress) {
        progress = false;
        for (let i = 0; i < 81; i++) {
            if (g[i] === 0) {
                const fit = candidates(g, i);
                if (fit.length === 0) return false;
                if (fit.length === 1) {
                    g[i] = fit[0];
                    progress = true;
                }
            }
        }
        for (const group of GROUPS) {
            for (let digit = 1; digit <= 9; digit++) {
                if (group.some(i => g[i] === digit)) continue;
                const places = group.filter(i => g[i] === 0 && canPlace(g, i, digit));
                if (places.length === 0) return false;
                if (places.length === 1) {
                    g[places[0]] = digit;
                    progress = true;
                }
            }
        }
    }
    return !g.includes(0);
}


// A Quick puzzle: the puzzle plus two more of each digit (fewer for a digit
// with fewer than two left out), at random cells, taken from its solution.
// Tries other cells until the result needs only easy steps.
function makeQuick(puzzle, answer) {
    let p = puzzle;
    for (let attempt = 0; attempt < 50; attempt++) {
        p = puzzle.slice();
        for (let digit = 1; digit <= 9; digit++) {
            const spots = shuffled([...Array(81).keys()].filter(i => p[i] === 0 && answer[i] === digit));
            for (const i of spots.slice(0, 2)) p[i] = digit;
        }
        if (easySteps(p)) return p;
    }
    // Hardly ever reached: add single digits until it is easy (a full board is).
    for (const i of shuffled([...Array(81).keys()])) {
        if (easySteps(p)) break;
        p[i] = answer[i];
    }
    return p;
}


// Lets Node load this file for tests (require("./solver.js")).
// A browser has no "module", so it skips this line.
if (typeof module !== "undefined") {
    module.exports = { PUZZLE, parse, rowOf, colOf, boxOf, show, sameGroup, canPlace, candidates, findConflicts, solve, countSolutions, solution, shuffled, fillRandom, generate, easySteps, makeQuick };
}
