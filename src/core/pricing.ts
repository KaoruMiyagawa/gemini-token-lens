import type { TurnTokenUsage } from '../contracts/usage';

type TokenRates = { input: number; output: number };
type RateSchedule = TokenRates | { short: TokenRates; long: TokenRates };

// Gemini Developer API Standard paid text rates in USD per million tokens.
// https://ai.google.dev/gemini-api/docs/pricing
const rates = new Map<string, RateSchedule>([
  ['gemini-2.5-pro', { short: { input: 1.25, output: 10 }, long: { input: 2.50, output: 15 } }],
  ['gemini-2.5-flash', { input: 0.30, output: 2.50 }],
  ['gemini-2.5-flash-lite', { input: 0.10, output: 0.40 }],
  ['gemini-3-flash-preview', { input: 0.50, output: 3 }],
  ['gemini-3.1-pro-preview', { short: { input: 2, output: 12 }, long: { input: 4, output: 18 } }],
  ['gemini-3.1-flash-lite', { input: 0.25, output: 1.50 }],
  ['gemini-3.5-flash-lite', { input: 0.30, output: 2.50 }],
  ['gemini-3.8-flash', { input: 0.75, output: 3.75 }],
  ['gemini-4-argon', { input: 4, output: 20 }],
  ['gemini-4-carbon', { input: 4, output: 20 }],
  ['gemini-4-neon', { input: 3, output: 15 }],
  ['gemini-4-hydrogen', { input: 1.50, output: 7.50 }],
]);

const flashPriceChangeUtc = Date.UTC(2027, 0, 1);

export function calculateTurnCostUsd(turn: Omit<TurnTokenUsage, 'costUsd' | 'turnId'>): number {
  const model = turn.model.replace(/^models\//, '');
  const apiModel = model === 'gemini-3.1-pro' ? 'gemini-3.1-pro-preview' : model;
  const schedule = rates.get(apiModel);
  if (!schedule) throw new Error(`No published Standard text rate is configured for model ${model}`);
  let price: TokenRates;
  if (model === 'gemini-3.8-flash' && turn.timestamp >= flashPriceChangeUtc) {
    price = { input: 1.50, output: 7.50 };
  } else {
    price = 'short' in schedule ? (turn.inputTokens > 200_000 ? schedule.long : schedule.short) : schedule;
  }
  return (turn.inputTokens * price.input + (turn.thinkingTokens + turn.outputTokens) * price.output) / 1_000_000;
}

export function calculateBreakEvenUsd(monthToDateCostUsd: number, subscriptionMonthlyUsd: number | null): number | null {
  return subscriptionMonthlyUsd === null ? null : Math.max(0, subscriptionMonthlyUsd - monthToDateCostUsd);
}
