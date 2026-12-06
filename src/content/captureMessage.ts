import { z } from 'zod/mini';
import { CAPTURE_CHANNEL } from './captureProtocol';

export { CAPTURE_CHANNEL } from './captureProtocol';

const id = z.string().check(z.regex(/^[\w-]{1,128}$/));
const count = z.int().check(z.nonnegative());
const timestamp = count.check(z.lte(8_640_000_000_000_000));
const turn = z.strictObject({
  conversationId: id,
  turnId: id,
  timestamp,
  model: z.string().check(z.regex(/^gemini-[a-z0-9.-]{1,100}$/)),
  inputTokens: count,
  thinkingTokens: count,
  outputTokens: count,
  contextLimit: z.nullable(z.int().check(z.positive())),
});

const quotaWindow = z.strictObject({
  percentUsed: z.number().check(z.gte(0), z.lte(100)),
  resetAt: timestamp.check(z.positive()),
});
const quota = z.strictObject({
  window5h: z.optional(quotaWindow),
  weekly: z.optional(quotaWindow),
}).check(z.refine(value => value.window5h !== undefined || value.weekly !== undefined));
const failure = {
  code: z.enum(['PARSE_FAILED', 'ENDPOINT_CHANGED']),
  message: z.string().check(z.minLength(1), z.maxLength(300)),
};

export const captureMessageSchema = z.discriminatedUnion('type', [
  z.strictObject({ channel: z.literal(CAPTURE_CHANNEL), type: z.literal('usage'), turns: z.array(turn).check(z.minLength(1)) }),
  z.strictObject({
    channel: z.literal(CAPTURE_CHANNEL), type: z.literal('quota'), quota: z.nullable(quota),
    account: z.string().check(z.regex(/^\d{1,10}$/)), observedAt: timestamp,
    error: z.optional(z.strictObject(failure)),
  }).check(z.refine(value => value.error === undefined || value.quota === null)),
  z.strictObject({
    channel: z.literal(CAPTURE_CHANNEL), type: z.literal('error'), ...failure,
  }),
]);
