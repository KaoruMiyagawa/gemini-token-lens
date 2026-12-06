import { z } from 'zod/mini';
import { CAPTURE_CHANNEL } from './captureProtocol';

export { CAPTURE_CHANNEL } from './captureProtocol';

const id = z.string().check(z.regex(/^[\w-]{1,128}$/));
const count = z.int().check(z.nonnegative());
const turn = z.strictObject({
  conversationId: id,
  turnId: id,
  timestamp: count.check(z.lte(8_640_000_000_000_000)),
  model: z.string().check(z.regex(/^gemini-[a-z0-9.-]{1,100}$/)),
  inputTokens: count,
  thinkingTokens: count,
  outputTokens: count,
  contextLimit: z.nullable(z.int().check(z.positive())),
});

export const captureMessageSchema = z.discriminatedUnion('type', [
  z.strictObject({ channel: z.literal(CAPTURE_CHANNEL), type: z.literal('usage'), turns: z.array(turn).check(z.minLength(1)) }),
  z.strictObject({
    channel: z.literal(CAPTURE_CHANNEL), type: z.literal('error'), code: z.enum(['PARSE_FAILED', 'ENDPOINT_CHANGED']),
    message: z.string().check(z.minLength(1), z.maxLength(300)),
  }),
]);
