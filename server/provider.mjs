import { loadEnvFile } from 'node:process';

const openAIBase = 'https://api.openai.com/v1';
const openDevBase = 'https://api.openai-next.com/v1';
const allowedBases = new Set([openAIBase, openDevBase]);

export function getProvider() {
  try {
    loadEnvFile();
  } catch (error) {
    if (error.code !== 'ENOENT') console.warn('Could not read the local AI configuration.');
  }
  const key = process.env.AI_API_KEY?.trim();
  const base = (process.env.AI_BASE_URL?.trim() || openAIBase).replace(/\/$/, '');
  const model = process.env.AI_MODEL?.trim() || (base === openAIBase ? 'gpt-4.1-mini' : undefined);
  return key && model && allowedBases.has(base) ? { key, model, base } : null;
}

export class ProviderError extends Error {
  constructor(message, { retryable = false } = {}) {
    super(message);
    this.retryable = retryable;
  }
}

const upstreamCodes = new Set([
  'invalid_api_key', 'model_not_found', 'insufficient_quota', 'rate_limit_exceeded',
  'context_length_exceeded', 'unsupported_value', 'invalid_request_error', 'server_error',
]);
const networkCodes = new Set([
  'ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'ECONNRESET', 'ENETUNREACH', 'ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT',
  'CERT_HAS_EXPIRED', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
]);

export async function requestJson(provider, system, input, { tokens, timeout, conversation = [] }) {
  let response;
  try {
    response = await fetch(`${provider.base}/chat/completions`, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(timeout),
      headers: { Authorization: `Bearer ${provider.key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: provider.model,
        max_completion_tokens: tokens,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: JSON.stringify(input) },
          ...conversation,
        ],
      }),
    });
  } catch (error) {
    if (error.name === 'TimeoutError') throw new ProviderError('The AI provider request timed out.');
    const code = error.cause?.code;
    throw new ProviderError(`Could not reach the AI provider${networkCodes.has(code) ? ` (${code})` : ''}.`, {
      retryable: ['ECONNRESET', 'EAI_AGAIN', 'ECONNREFUSED', 'ETIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT'].includes(code),
    });
  }
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    const code = payload?.error?.code;
    throw new ProviderError(`The AI provider returned HTTP ${response.status}${upstreamCodes.has(code) ? ` (${code})` : ''}.`, {
      retryable: [502, 503, 504].includes(response.status),
    });
  }

  try {
    const payload = await response.json();
    const choice = payload?.choices?.[0];
    if (choice?.finish_reason === 'length') throw new ProviderError('The AI provider reached its response length limit.');
    if (choice?.finish_reason === 'content_filter' || choice?.message?.refusal) {
      throw new ProviderError('The AI provider declined to generate content for the supplied material.');
    }
    const result = JSON.parse(choice.message.content);
    if (JSON.stringify(result).includes(provider.key)) throw new Error();
    return result;
  } catch (error) {
    if (error instanceof ProviderError) throw error;
    if (error.name === 'TimeoutError' || error.name === 'AbortError') {
      throw new ProviderError('The AI provider response timed out.');
    }
    throw new ProviderError('The AI provider did not return a readable JSON response.');
  }
}
