const tokenParts = /(?<word>(?:\p{Script=Latin}\p{M}*)+)|(?<digits>[0-9]+)|(?<punctuation>[\x21-\x2f\x3a-\x40\x5b-\x60\x7b-\x7e]+)|(?<emoji>\p{Extended_Pictographic})|[^\s\p{C}\p{M}]/gu;

export function estimateVisibleTokens(text: string): number {
  let tokens = 0;
  for (const match of text.normalize('NFC').matchAll(tokenParts)) {
    const { word, digits, punctuation, emoji } = match.groups ?? {};
    if (word) tokens += Math.max(1, word.length / 5);
    else if (digits) tokens += Math.ceil(digits.length / 3);
    else if (punctuation) tokens += Math.ceil(punctuation.length / 2);
    else tokens += emoji ? 2 : 1; // Count CJK, kana and Hangul individually.
  }
  return Math.ceil(tokens);
}
