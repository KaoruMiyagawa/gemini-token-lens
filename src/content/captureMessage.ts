import { z } from 'zod/mini';
import { quotaSchema } from '../core/storage';
import { CAPTURE_CHANNEL } from './captureProtocol';
import { isQuotaRefreshId } from './quotaRefresh';

export { CAPTURE_CHANNEL } from './captureProtocol';

const id = z.string().check(z.regex(/^[\w-]{1,128}$/));
const count = z.int().check(z.nonnegative());
const timestamp = count.check(z.lte(8_640_000_000_000_000));
const account = z.string().check(z.regex(/^\d{1,10}$/));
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

const failure = {
  code: z.enum(['PARSE_FAILED', 'ENDPOINT_CHANGED']),
  message: z.string().check(z.minLength(1), z.maxLength(300)),
};

export const captureMessageSchema = z.discriminatedUnion('type', [
  z.strictObject({ channel: z.literal(CAPTURE_CHANNEL), type: z.literal('usage'), turns: z.array(turn).check(z.minLength(1)) }),
  z.strictObject({
    channel: z.literal(CAPTURE_CHANNEL), type: z.literal('quota'), quota: z.nullable(quotaSchema),
    account, observedAt: timestamp, requestId: z.optional(z.string().check(z.refine(isQuotaRefreshId))),
    error: z.optional(z.strictObject(failure)),
  }).check(z.refine(value => value.error === undefined || value.quota === null)),
  z.strictObject({ channel: z.literal(CAPTURE_CHANNEL), type: z.literal('sessionComplete'), account }),
  z.strictObject({
    channel: z.literal(CAPTURE_CHANNEL), type: z.literal('error'), ...failure,
  }),
]);
