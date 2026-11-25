import { amountIn } from "./care-rules";
import { classifyExpense, words } from "./expense-category";

/** Words that say something is wrong, not that money was spent: those messages go to the reader. */
const BROKEN = /broken|not working|stopped|damage|leak|crack|kharab|kharaab|toot|band hai|ಹಾಳ|ಕೆಟ್ಟ|ಒಡೆ|పాడ|పగ|ఆగిపో|खराब|टूट|बंद है/i;

/**
 * Is this typed message plainly an expense: an amount and a clear category word, even misspelt ("groceries 1500", "grocry 800"), not about one of this PG's own
 * services, checklists or equipment (those need the reader to match them), and not saying something is broken? Then the question goes out at once
 * and the message does not wait for the reader.
 */
export function isQuickExpense(text: string, ownNames: string[]): boolean {
  if (!amountIn(text)) return false;
  if ((classifyExpense(text)?.score ?? 0) < 0.8) return false;
  if (BROKEN.test(text)) return false;
  const typed = new Set(words(text));
  return !ownNames.some((name) => words(name).some((w) => w.length > 3 && typed.has(w)));
}
