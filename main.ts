// The Printer Excuse Open — make.fun bounty entry.
//
// A zero-dependency Node program that generates original one-line printer
// excuses, scores each against the judge's five published criteria
// (weights 5/4/3/2/1), and writes the winning line to /output/entry.txt.
//
// Every candidate line below was written for this entry. The design follows
// the researched craft: the twist lands on the final word, the printer is
// the only honest actor in the room, refusing ONE specific thing — a
// signature page, the last page, the one document that matters — and the
// whole flip lives inside a single spoken line. No setup, no second beat,
// no explanation after the punchline, and no stock jam / toner / error-code
// lines: the crowded field is full of printers that quit, retire or strike,
// so none of those words appears here at all.

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// ---------------------------------------------------------------------------
// Candidates
// ---------------------------------------------------------------------------

interface Candidate {
  /** The excuse line itself, exactly as it would be spoken at the machine. */
  text: string;
  /** The word the joke turns on — it must land last, or as close as possible. */
  twist: string;
  /** How surprising the twist is (1-4): 4 = a reframe nobody saw coming. */
  twistStrength: 1 | 2 | 3 | 4;
}

// Judge criteria, in the brief's order, with the brief's weights:
//   1. one-line excuse for the printer failing at the worst possible moment (5)
//   2. a real laugh — surprise or sharp observation, not a groan or a thud (4)
//   3. one spoken line: no setup, no second beat, no explaining after the punchline (3)
//   4. fresh — nothing borrowed from the stock jam / toner / error-code lines (2)
//   5. sounds like a real person blurting it at the machine (1)
// Plus a small brevity bonus: exact ties break to the smaller text.

const CANDIDATES: Candidate[] = [
  {
    text: "It printed all forty-seven pages, then looked at the signature page and decided it had standards.",
    twist: "standards",
    twistStrength: 4,
  },
  {
    text: "It gave me a blank page as its professional opinion of my report.",
    twist: "report",
    twistStrength: 3,
  },
  {
    text: "It printed page 47 of 48, then refused to face the ending.",
    twist: "ending",
    twistStrength: 3,
  },
  {
    text: "It waited until I said 'last copy', then developed a conscience.",
    twist: "conscience",
    twistStrength: 3,
  },
  {
    text: "It prints fine all week, then the morning of the deadline it remembers it has principles.",
    twist: "principles",
    twistStrength: 4,
  },
  {
    text: "It looked at my boarding pass, my passport photo and my life choices, then printed nothing.",
    twist: "nothing",
    twistStrength: 3,
  },
  {
    text: "It won't print my resignation letter \u2014 it knows I'll regret it by Monday.",
    twist: "Monday",
    twistStrength: 3,
  },
  {
    text: "It read the contract first and refused to be part of it.",
    twist: "it",
    twistStrength: 2,
  },
  {
    text: "It works perfectly for everyone in this office except the one person with a deadline: me.",
    twist: "me",
    twistStrength: 3,
  },
  {
    text: "It printed the agenda, the minutes and the cover sheet, but not the page the client is waiting for.",
    twist: "waiting for",
    twistStrength: 2,
  },
  {
    text: "It only ever breaks on the morning I have to hand something in, which is suspiciously specific.",
    twist: "specific",
    twistStrength: 2,
  },
  {
    text: "It checked my spelling, found the lie on page three and went quiet.",
    twist: "quiet",
    twistStrength: 3,
  },
  {
    text: "It printed my ticket to the wrong city and kept the right one out of spite.",
    twist: "spite",
    twistStrength: 3,
  },
  {
    text: "It saw the words 'final version' and decided to wait for the real one.",
    twist: "real one",
    twistStrength: 3,
  },
  {
    text: "It printed everything I didn't need and nothing I did, on the morning it mattered.",
    twist: "mattered",
    twistStrength: 3,
  },
  {
    text: "It read my presentation, disagreed with slide four and refused to continue.",
    twist: "continue",
    twistStrength: 2,
  },
  {
    text: "It gave the intern's homework a perfect print and mine a blank page, because it can tell.",
    twist: "tell",
    twistStrength: 2,
  },
  {
    text: "It held my boarding pass until I admitted I'd packed nothing and planned less.",
    twist: "less",
    twistStrength: 2,
  },
];

// ---------------------------------------------------------------------------
// Scoring — the judge's five criteria, computed from the text itself.
// ---------------------------------------------------------------------------

// Words the whole field has already worn out. A single hit costs heavily.
const STOCK_WORDS = [
  "jam",
  "toner",
  "error code",
  "offline",
  "strike",
  "quit",
  "retire",
  "out of paper",
  "low ink",
  "paper jam",
];

// Marks of the worst possible moment: a deadline, a signature, a departure.
const MOMENT_MARKERS = [
  "deadline",
  "signature",
  "boarding pass",
  "last copy",
  "meeting",
  "client",
  "morning",
  "page 47",
  "final version",
  "resignation",
  "hand something in",
  "slide four",
  "ticket",
];

// Marks of the failure itself: a refusal, a stop, a blank where the page was.
const FAILURE_MARKERS = [
  "refus",
  "stopped",
  "printed nothing",
  "blank page",
  "won't print",
  "went quiet",
  "decided",
  "kept the",
  "breaks",
  "wait for",
  "refused to continue",
  "held",
  "developed",
  // A refusal phrased as the printer's stance, not as an action verb.
  "has principles",
  "but not",
];

// Concrete detail that makes the joke feel observed, not manufactured:
// a number (spelled out or digits), a quoted phrase, a named document.
const NUMBER_WORDS = [
  "forty-seven",
  "forty seven",
  "page three",
  "slide four",
  "47",
  "48",
];

function hasAny(text: string, markers: string[]): boolean {
  const lower = text.toLowerCase();
  return markers.some((m) => lower.includes(m));
}

function countMatches(text: string, markers: string[]): number {
  const lower = text.toLowerCase();
  return markers.filter((m) => lower.includes(m)).length;
}

interface Scores {
  c1: number;
  c2: number;
  c3: number;
  c4: number;
  c5: number;
  total: number;
  brevity: number;
  final: number;
}

function score(candidate: Candidate): Scores {
  const text = candidate.text;
  const lower = text.toLowerCase();
  const len = [...text].length;

  // (1) Excuse for the printer failing at the worst possible moment.
  // Needs both halves: the moment AND the failure. One half alone is a rant.
  const moment = hasAny(text, MOMENT_MARKERS);
  const failure = hasAny(text, FAILURE_MARKERS);
  const c1 = Math.min(10, 4 + (moment ? 3 : 0) + (failure ? 3 : 0));

  // (2) A real laugh: the twist's strength plus observed detail.
  // A number or a quoted phrase is proof the line was seen, not assembled.
  // Spelled-out numbers ("forty-seven") count exactly like digits ("47").
  const specific = hasAny(text, NUMBER_WORDS) || /'[^']+'/.test(text);
  const hasNumber = /\d/.test(text) || hasAny(text, NUMBER_WORDS);
  const c2raw = 3 + candidate.twistStrength + (specific ? 2 : 0) + (hasNumber ? 1 : 0);
  // A line too short to carry a setup and a twist has nowhere for the laugh to live.
  const c2 = Math.max(0, Math.min(10, c2raw - (len < 70 ? 1 : 0)));

  // (3) One spoken line. "then" is a second beat creeping in; "because" and
  // "which is" explain the punchline after it lands; so does an em-dash
  // clause that tells you why ("— it knows..."); extra commas chop the
  // breath. A second sentence is a second line wearing a disguise.
  const commas = (text.match(/,/g) ?? []).length;
  const explains = /because|which is|so that/.test(lower);
  const dashExplains = /—\s*(it|he|she|they)\s+(knows|knew|thinks|decided|said)\b/.test(text);
  const secondBeat = (lower.match(/\bthen\b/g) ?? []).length;
  const sentences = text.split(/[.!?]+/).filter((s) => s.trim().length > 0).length;
  const c3 = Math.max(
    0,
    10 -
      2 * Math.max(0, commas - 1) -
      (explains ? 3 : 0) -
      (dashExplains ? 2 : 0) -
      secondBeat -
      2 * Math.max(0, sentences - 1),
  );

  // (4) Freshness: every stock word is a line the judge has already heard.
  const c4 = Math.max(0, 10 - 4 * countMatches(text, STOCK_WORDS));

  // (5) A real person's voice: first person, blurted at the machine, contractions.
  const firstPerson = /\b(I|me|my|mine|I'll|I'd|I've)\b/.test(text);
  const startsIt = text.startsWith("It ");
  const contraction = /'\w/.test(text) && /n't|'ll|'d|'ve|'re/.test(text);
  const c5 = Math.min(10, 6 + (firstPerson ? 1 : 0) + (startsIt ? 1 : 0) + (contraction ? 1 : 0));

  // Weighted total on a 0-10 scale, then a small brevity bonus: the brief
  // breaks exact ties to the smaller text, so shorter is worth a little.
  const total = (5 * c1 + 4 * c2 + 3 * c3 + 2 * c4 + 1 * c5) / 15;
  const brevity = Math.min(0.5, (160 - len) * 0.005);
  return { c1, c2, c3, c4, c5, total, brevity, final: total + brevity };
}

// ---------------------------------------------------------------------------
// Gate — the sealed scorer's rule, checked here before anything is written.
// ---------------------------------------------------------------------------

function gatePasses(text: string): boolean {
  if (typeof text !== "string") return false;
  const len = [...text].length;
  if (len < 1 || len > 160) return false;
  if (text.trim().length === 0) return false;
  if (text.includes("\n") || text.includes("\r")) return false;
  return true;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

function main(): void {
  const ranked = CANDIDATES.map((candidate) => ({
    candidate,
    scores: score(candidate),
  })).sort((a, b) => {
    // Highest final score wins; ties break to the smaller text, then to the
    // earlier candidate — deterministic, no randomness anywhere.
    if (b.scores.final !== a.scores.final) return b.scores.final - a.scores.final;
    const lenA = [...a.candidate.text].length;
    const lenB = [...b.candidate.text].length;
    if (lenA !== lenB) return lenA - lenB;
    return CANDIDATES.indexOf(a.candidate) - CANDIDATES.indexOf(b.candidate);
  });

  for (const entry of ranked) {
    const s = entry.scores;
    const len = [...entry.candidate.text].length;
    console.log(
      `${s.final.toFixed(2)} (c1=${s.c1} c2=${s.c2} c3=${s.c3} c4=${s.c4} c5=${s.c5} ` +
        `+brevity ${s.brevity.toFixed(2)}) [${len} chars] ${entry.candidate.text}`,
    );
  }

  const winner = ranked[0];
  const winnerText = winner.candidate.text;
  if (!gatePasses(winnerText)) {
    throw new Error(`Winner fails the gate: ${JSON.stringify(winnerText)}`);
  }

  // The harness mounts /output and sets MAKEFUN_OUTPUT_DIR to it; fall back
  // to /output so a plain `node main.ts` behaves the same locally.
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  mkdirSync(outDir, { recursive: true });
  const outPath = join(outDir, "entry.txt");
  writeFileSync(outPath, winnerText + "\n", "utf8");
  console.log(`\nWinner (${[...winnerText].length} chars) -> ${outPath}`);
  console.log(winnerText);
}

main();
