// The Anthropic Messages API, through the official SDK (which retries the
// failures worth retrying). Images go first and the instruction last, the
// ordering the API documentation recommends for vision requests.
import Anthropic from '@anthropic-ai/sdk';
import { config } from '../../../config.js';
import { HttpError } from '../../../lib/errors.js';

// Current models think before they answer, and that thinking counts towards
// this ceiling. A tight one cuts the reply off half way through its JSON;
// only what's actually written is billed.
const MAX_TOKENS = 16_000;

let client = null;
const getClient = () => (client ??= new Anthropic({ apiKey: config.ai.anthropicKey, timeout: 150_000, maxRetries: 1 }));

function explain(err) {
  // Log the provider's reason for the operator; never echo it to the user
  // (it can include request details).
  console.error(`Anthropic API error ${err.status ?? ''}: ${String(err.message).slice(0, 500)}`);
  if (err instanceof Anthropic.APIConnectionTimeoutError) {
    return new HttpError(504, 'The AI service took too long to answer. Try again.', 'AI_UNAVAILABLE');
  }
  if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
    return new HttpError(502, 'The AI service turned down this server’s key. Whoever runs this Moodloom needs to check ANTHROPIC_API_KEY.', 'AI_KEY_REJECTED');
  }
  if (err instanceof Anthropic.RateLimitError || err.status === 529) {
    return new HttpError(503, 'The AI service is busy right now. Try again in a minute.', 'AI_UNAVAILABLE');
  }
  if (err instanceof Anthropic.APIConnectionError) {
    return new HttpError(503, 'Can’t reach the AI service right now. Try again in a minute.', 'AI_UNAVAILABLE');
  }
  return new HttpError(502, 'The AI service could not complete that request.', 'AI_UNAVAILABLE');
}

export const anthropicProvider = {
  name: 'anthropic',
  get model() {
    return config.ai.model;
  },
  /**
   * @param {{system: string, images: Array<{mediaType: string, base64: string, label: string}>, prompt: string}} request
   * @returns {Promise<{text: string, usage: object|null, model: string}>}
   */
  async complete({ system, images, prompt }) {
    const content = [];
    for (const image of images) {
      content.push({ type: 'text', text: image.label });
      content.push({ type: 'image', source: { type: 'base64', media_type: image.mediaType, data: image.base64 } });
    }
    content.push({ type: 'text', text: prompt });

    let reply;
    try {
      reply = await getClient().messages.create({
        model: config.ai.model,
        max_tokens: MAX_TOKENS,
        ...(config.ai.effort && { output_config: { effort: config.ai.effort } }),
        system,
        messages: [{ role: 'user', content }],
      });
    } catch (err) {
      if (err instanceof Anthropic.APIError) throw explain(err);
      throw err;
    }

    if (reply.stop_reason === 'refusal') {
      throw new HttpError(422, 'The AI service declined to write about these references.', 'AI_DECLINED');
    }
    if (reply.stop_reason === 'max_tokens') {
      console.error(`Anthropic reply hit the ${MAX_TOKENS} token ceiling (${config.ai.model}).`);
      throw new HttpError(502, 'The AI reply was cut short. Try again.', 'AI_BAD_REPLY');
    }
    const text = reply.content
      .filter((block) => block.type === 'text')
      .map((block) => block.text)
      .join('');
    return { text, usage: reply.usage || null, model: reply.model || config.ai.model };
  },
};
