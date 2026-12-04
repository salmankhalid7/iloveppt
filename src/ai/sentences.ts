/**
 * Split a source document into numbered sentences (PLAN.md §7 "Source
 * grounding"). The planner and writer cite these ids for every fact and
 * number, and the editor links each number back to its sentence.
 *
 * Ids start at 1 and are stable for a given text, so they can be stored.
 */

export interface Sentence {
  id: number;
  text: string;
}

/** Words whose trailing period doesn't end a sentence. */
const ABBREVIATIONS = new Set(
  [
    "e.g", "i.e", "etc", "vs", "approx", "inc", "ltd", "co", "corp", "dept", "est", "fig", "no",
    "mr", "mrs", "ms", "dr", "prof", "sr", "jr", "st", "mt",
    "jan", "feb", "mar", "apr", "jun", "jul", "aug", "sep", "sept", "oct", "nov", "dec",
    "u.s", "u.k", "e.u",
  ],
);

/** A line that is a list item or heading stands on its own even without a full stop. */
const LIST_ITEM = /^\s*(?:[-*•▪◦·]|\d{1,3}[.)]|[a-z][.)])\s+/i;

function splitParagraph(paragraph: string): string[] {
  const out: string[] = [];
  // Candidate boundary: . ! ? (optionally followed by closing quotes/brackets) then whitespace.
  const re = /[.!?]+["'”’)\]]*\s+/g;
  let start = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(paragraph))) {
    const end = m.index + m[0].length;
    const before = paragraph.slice(start, m.index + 1);
    const lastWord = before.match(/([A-Za-z.]+)\.$/)?.[1] ?? "";
    const next = paragraph.slice(end, end + 1);
    // Known abbreviations, or a single capital letter (an initial: "J. Smith").
    const isAbbrev = ABBREVIATIONS.has(lastWord.toLowerCase()) || /^[A-Z]$/.test(lastWord);
    // A boundary needs the next sentence to start like one (capital, digit, quote, currency).
    const looksLikeStart = /[A-Z0-9"“'‘(\[$€£¥]/.test(next);
    if (!isAbbrev && looksLikeStart) {
      out.push(paragraph.slice(start, end).trim());
      start = end;
    }
  }
  const rest = paragraph.slice(start).trim();
  if (rest) out.push(rest);
  return out;
}

export function splitSentences(text: string): Sentence[] {
  const pieces: string[] = [];
  for (const block of text.split(/\n{2,}/)) {
    // Inside a block, each list item or short heading line is its own unit;
    // other line breaks are soft wraps (common in PDF text) and get joined.
    let current = "";
    for (const line of block.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      if (LIST_ITEM.test(trimmed) && current) {
        pieces.push(current);
        current = trimmed;
      } else {
        current = current ? `${current} ${trimmed}` : trimmed;
      }
    }
    if (current) pieces.push(current);
  }

  const sentences: Sentence[] = [];
  for (const piece of pieces) {
    for (const s of splitParagraph(piece)) {
      const clean = s.replace(/\s+/g, " ").trim();
      if (clean) sentences.push({ id: sentences.length + 1, text: clean });
    }
  }
  return sentences;
}

/** "[12] Sentence text" lines, the format the AI reads and cites. */
export function formatNumbered(sentences: Sentence[]): string {
  return sentences.map((s) => `[${s.id}] ${s.text}`).join("\n");
}
