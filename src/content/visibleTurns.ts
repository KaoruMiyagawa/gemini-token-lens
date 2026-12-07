import { estimateVisibleTokens } from '../core/localEstimator';
import { calculateTurnCostUsd } from '../core/pricing';
import type { UsageEvent } from '../core/storage';

const roundSelector = '[data-test-id="chat-history-container"] .conversation-container';
const modelSelector = '[data-test-id="bard-mode-menu-button"]';
const promptSelector = ':scope > user-query .query-text';
const responseSelector = ':scope > model-response';
const contentIdPrefix = 'message-content-id-';
const contentSelector = `message-content[id^="${contentIdPrefix}r_"]`;
const replySelector = '.markdown-main-panel';
const stopSelector = ':is(input-area-v2, input-area) button:is([aria-label="停止回答"], [aria-label="Stop response"], [aria-label="Stop generating"])';
const thoughtsSelector = 'model-thoughts, model-response-thoughts, response-thoughts';
const thoughtContentSelector = '.thoughts-content, .model-thoughts-content, [data-test-id="thoughts-content"]';

function isRendered(element: Element | null): element is Element {
  return element !== null && !element.closest('[hidden]') &&
    element.checkVisibility({ opacityProperty: true, visibilityProperty: true });
}

function isVisible(element: Element | null): element is Element {
  return isRendered(element) && !element.closest('[aria-hidden="true"]');
}

function visibleText(element: HTMLElement | null): string {
  return element && isVisible(element) ? element.innerText.trim() : '';
}

function visiblePrompt(round: Element): string {
  const prompt = round.querySelector<HTMLElement>(promptSelector);
  if (!prompt || !isVisible(prompt)) return '';
  const lines = prompt.querySelectorAll<HTMLElement>('.query-text-line');
  // Gemini marks the visual copy aria-hidden and renders a separate screen-reader heading.
  return lines.length ? Array.from(lines).filter(isRendered).map(line => line.innerText).join('\n') : prompt.innerText;
}

function* latestVisibleRounds(root: Document): Generator<Element> {
  const rounds = root.querySelectorAll(roundSelector);
  for (let index = rounds.length - 1; index >= 0; index--) {
    const round = rounds[index];
    if (round && isVisible(round)) yield round;
  }
}

function visibleResponse(round: Element) {
  const response = round.querySelector(responseSelector);
  if (!response) return null;
  for (const message of response.querySelectorAll(contentSelector)) {
    const turnId = message.id.slice(contentIdPrefix.length);
    const reply = message.querySelector<HTMLElement>(replySelector);
    if (reply && isVisible(reply) && /^r_[\w-]+$/.test(turnId)) return { response, turnId, reply };
  }
  return null;
}

function visibleThoughtTokens(response: Element): number {
  let tokens = 0;
  for (const thoughts of response.querySelectorAll(thoughtsSelector)) {
    tokens += estimateVisibleTokens(visibleText(thoughts.querySelector<HTMLElement>(thoughtContentSelector)));
  }
  return tokens;
}

export function readVisibleTurns(root: Document, conversationId: string, timestamp: number): UsageEvent[] {
  const model = visibleText(root.querySelector<HTMLElement>(modelSelector)) || 'gemini-web-estimated';
  const events: UsageEvent[] = [];
  let inputTokens = 0;
  for (const round of root.querySelectorAll(roundSelector)) {
    if (!isVisible(round)) continue;
    inputTokens += estimateVisibleTokens(visiblePrompt(round));
    const result = visibleResponse(round);
    if (!result || result.reply.getAttribute('aria-busy') === 'true') continue;
    const outputTokens = estimateVisibleTokens(result.reply.innerText);
    if (outputTokens === 0) continue;
    const thinkingTokens = visibleThoughtTokens(result.response);
    const counts = { timestamp, inputTokens, outputTokens, thinkingTokens };
    events.push({ conversationId, contextLimit: null, turn: {
      ...counts, turnId: result.turnId, model, estimated: true,
      costUsd: calculateTurnCostUsd({ ...counts, model: 'gemini-2.5-flash' }),
    } });
    inputTokens += outputTokens;
  }
  return events;
}

export function readLatestVisibleResponseId(root: Document): string | null {
  for (const round of latestVisibleRounds(root)) {
    const turnId = visibleResponse(round)?.turnId;
    if (turnId) return turnId;
  }
  return null;
}

export function isVisibleReplyStreaming(root: Document): boolean {
  if (isVisible(root.querySelector(stopSelector))) return true;
  for (const round of latestVisibleRounds(root)) {
    return visibleResponse(round)?.reply.getAttribute('aria-busy') === 'true';
  }
  return false;
}
