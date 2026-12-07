import { describe, expect, it } from 'vitest';
import { isVisibleReplyStreaming, readLatestVisibleResponseId, readVisibleTurns } from '../src/content/visibleTurns';

const timestamp = 1_800_000_000_000;

type FixtureElement = Pick<HTMLElement, 'innerText' | 'id' | 'checkVisibility' | 'closest' | 'getAttribute'> & {
  queries: Record<string, FixtureElement[]>;
  querySelector: (selector: string) => FixtureElement | null;
  querySelectorAll: (selector: string) => FixtureElement[];
};

// Vitest runs in Node. The fixture supplies the rendered text and layout visibility exposed by Chrome.
function element(text = '', visible = true, attributes: Record<string, string> = {}): FixtureElement {
  const queries: FixtureElement['queries'] = {};
  return {
    queries,
    innerText: text,
    id: attributes.id ?? '',
    checkVisibility: () => visible,
    closest: () => null,
    getAttribute: (name: string) => attributes[name] ?? null,
    querySelector: (selector: string) => queries[selector]?.[0] ?? null,
    querySelectorAll: (selector: string) => queries[selector] ?? [],
  };
}

function round(id: string, user: string, reply: string, options: {
  busy?: boolean;
  visible?: boolean;
  hasWrapperBox?: boolean;
  thinking?: string;
  thoughtVisible?: boolean;
} = {}) {
  const container = element('', options.visible);
  const message = element('', options.hasWrapperBox, { id: `message-content-id-${id}` });
  const response = element('', options.hasWrapperBox);
  const answer = element(reply, true, { 'aria-busy': String(options.busy ?? false) });
  container.queries[':scope > user-query .query-text'] = [element(user)];
  container.queries[':scope > model-response'] = [response];
  response.queries['message-content[id^="message-content-id-r_"]'] = [message];
  message.queries['.markdown-main-panel'] = [answer];
  if (options.thinking) {
    const thought = element('Thoughts');
    thought.queries['.thoughts-content, .model-thoughts-content, [data-test-id="thoughts-content"]'] = [
      element(options.thinking, options.thoughtVisible),
    ];
    response.queries['model-thoughts, model-response-thoughts, response-thoughts'] = [thought];
  }
  return container;
}

function documentWith(rounds: ReturnType<typeof round>[], model = ''): Document {
  const root = element();
  root.queries['[data-test-id="chat-history-container"] .conversation-container'] = rounds;
  root.queries['[data-test-id="bard-mode-menu-button"]'] = [element(model)];
  return root as unknown as Document;
}

describe('readVisibleTurns', () => {
  it('records completed replies in order and counts preceding user and reply text as context', () => {
    const root = documentWith([
      round('r_first', 'One two', 'Three', { thinking: 'Some thoughts' }),
      round('r_second', 'Four', 'Five six', { thinking: 'Hidden thought', thoughtVisible: false }),
    ], '  Neon\n高  ');

    expect(readVisibleTurns(root, 'thread', timestamp)).toEqual([
      { conversationId: 'thread', contextLimit: null, turn: {
        turnId: 'r_first', timestamp, model: 'Neon\n高', estimated: true, inputTokens: 2, thinkingTokens: 3, outputTokens: 1,
        costUsd: (2 * 0.3 + (3 + 1) * 2.5) / 1_000_000,
      } },
      { conversationId: 'thread', contextLimit: null, turn: {
        turnId: 'r_second', timestamp, model: 'Neon\n高', estimated: true, inputTokens: 4, thinkingTokens: 0, outputTokens: 2,
        costUsd: (4 * 0.3 + 2 * 2.5) / 1_000_000,
      } },
    ]);
  });

  it('leaves a streaming reply out of the completed estimates', () => {
    const root = documentWith([
      round('r_complete', 'One', 'Two'),
      round('r_loading', 'Three', 'Still streaming', { busy: true }),
    ]);

    expect(isVisibleReplyStreaming(root)).toBe(true);
    expect(readLatestVisibleResponseId(root)).toBe('r_loading');
    expect(readVisibleTurns(root, 'thread', timestamp).map(({ turn }) => turn.turnId)).toEqual(['r_complete']);
  });

  it('reads a rendered reply when its structural wrappers use display contents', () => {
    const root = documentWith([round('r_visible', 'One', 'Two', { hasWrapperBox: false })]);

    expect(readLatestVisibleResponseId(root)).toBe('r_visible');
    expect(readVisibleTurns(root, 'thread', timestamp)).toMatchObject([{ turn: { outputTokens: 1 } }]);
  });

  it('counts rendered prompt lines once when the wrapper also contains a screen reader copy', () => {
    const current = round('r_visible', '您说：你好\n你好\n世界', '您好');
    const prompt = current.querySelector(':scope > user-query .query-text')!;
    prompt.queries['.query-text-line'] = [
      element('你好', true, { 'aria-hidden': 'true' }),
      element('世界', true, { 'aria-hidden': 'true' }),
      element('隐藏', false),
    ];

    expect(readVisibleTurns(documentWith([current]), 'thread', timestamp))
      .toMatchObject([{ turn: { inputTokens: 4 } }]);
  });

  it('ignores hidden alternates and uses the fallback model without a visible label', () => {
    const root = documentWith([
      round('r_visible', 'One', 'Two'),
      round('r_hidden', 'Three', 'Hidden', { busy: true, visible: false }),
    ]);

    expect(isVisibleReplyStreaming(root)).toBe(false);
    expect(readLatestVisibleResponseId(root)).toBe('r_visible');
    expect(readVisibleTurns(root, 'thread', timestamp)).toMatchObject([
      { turn: { turnId: 'r_visible', model: 'gemini-web-estimated' } },
    ]);
  });
});
