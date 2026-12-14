// The AI provider call (v3.1), chosen at AI setup on 14 December 2026: Anthropic (Claude API).
// This is the only file that names the provider, its SDK or its key; the instructions live in ai-check.js.
// The model is read from AI_MODEL (set by the builder in Netlify), never written in the code.
// Switching provider changes only this file, its key name in Netlify and the provider's name in the privacy text.
'use strict';

const { LIMITS, REPLY_SCHEMA } = require('./ai-check.js');

function modelName() {
  const m = (process.env.AI_MODEL || '').trim();
  return m || null;
}

// Returns { text, input_tokens, output_tokens }; text is null when the reply cannot be used.
// No retry: one call per click. The SDK is loaded only when a real call is made.
async function callModel(model, system, user) {
  if (!process.env.ANTHROPIC_API_KEY) throw new Error('ANTHROPIC_API_KEY is not set');
  const Anthropic = require('@anthropic-ai/sdk');
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 0, timeout: LIMITS.aiTimeoutMs });
  const r = await client.messages.create({
    model,
    max_tokens: LIMITS.answerTokens,
    // No thinking setting: the model's default; effort low keeps the reply short and inside the time limit.
    output_config: { effort: 'low', format: { type: 'json_schema', schema: REPLY_SCHEMA } },
    system,
    messages: [{ role: 'user', content: user }],
  });
  const usage = r.usage || {};
  const text = r.stop_reason === 'end_turn'
    ? r.content.filter((b) => b.type === 'text').map((b) => b.text).join('')
    : null; // cut off, refused or anything else: a failed check
  return { text, input_tokens: usage.input_tokens, output_tokens: usage.output_tokens };
}

module.exports = { modelName, callModel };
