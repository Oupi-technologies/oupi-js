# OUPI SDK for JavaScript / TypeScript

<p align="center">
  <img src="https://oupi.ai/images/logo-dark.svg" alt="OUPI" width="120">
  <br>
  <strong>Unified access to 40+ AI models through one European-hosted API.</strong>
  <br>
  <a href="https://docs.oupi.ai">Documentation</a> · <a href="https://api.oupi.ai/docs">API Reference</a> · <a href="https://app.oupi.ai">Dashboard</a>
</p>

---

[![npm version](https://badge.fury.io/js/%40oupi%2Fsdk.svg)](https://www.npmjs.com/package/@oupi/sdk)
[![Node 18+](https://img.shields.io/badge/node-18+-green.svg)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-ready-blue.svg)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

## Why OUPI?

- **One API, 40+ models** — GPT-4o, Claude, Gemini, DeepSeek, Mistral, Llama…
- **Full TypeScript support** — Complete type definitions out of the box
- **Zero dependencies** — Uses native `fetch` (Node 18+ / browsers)
- **Streaming with AsyncGenerator** — `for await...of` syntax
- **European-hosted** — GDPR-compliant, data stays in Europe

## Installation

```bash
npm install @oupi/sdk
# or
yarn add @oupi/sdk
# or
pnpm add @oupi/sdk
```

Or install from GitHub:

```bash
npm install oupi-tech/oupi-js
```

## Quick Start

```typescript
import { OupiClient } from '@oupi/sdk';

const client = new OupiClient({ apiKey: 'your-api-token' });

// Chat with any model
const response = await client.chat.create({
  model: 'gpt-4o-mini',
  messages: [{ role: 'user', content: 'What is the capital of France?' }],
});
console.log(response.choices[0].message.content);
```

## Features

### Chat Completions (OpenAI-compatible)

```typescript
const response = await client.chat.create({
  model: 'claude-sonnet-4-5-20250929',
  messages: [
    { role: 'system', content: 'You are a helpful assistant.' },
    { role: 'user', content: 'Explain quantum computing simply.' },
  ],
  temperature: 0.7,
  max_tokens: 1000,
});
console.log(response.choices[0].message.content);
```

### Streaming

```typescript
const stream = await client.chat.create({
  model: 'gemini-2.0-flash',
  messages: [{ role: 'user', content: 'Write a short story about a robot.' }],
  stream: true,
});

for await (const chunk of stream) {
  process.stdout.write(chunk);
}
```

**In the browser:**

```typescript
const stream = await client.chat.create({ ...opts, stream: true });

const outputEl = document.getElementById('output');
for await (const chunk of stream) {
  outputEl.textContent += chunk;
}
```

### Image Generation

```typescript
const images = await client.images.generate({
  prompt: 'A serene Japanese garden at sunset, watercolor style',
  model: 'dall-e-3',
  size: '1024x1024',
  quality: 'hd',
});
console.log(images[0].url);
```

### AI Writer (Templates)

```typescript
// List templates
const templates = await client.writer.templates();

// Generate content
const result = await client.writer.generate({
  templateSlug: 'blog-post',
  fields: { title: 'The Future of AI', keywords: 'AI, innovation' },
  language: 'en',
  creativity: 0.8,
});
```

### RAG (Knowledge Bases)

```typescript
const results = await client.rag.search('kb_123', 'deployment process', 5);
results.forEach((r) => console.log(`${r.score.toFixed(2)} — ${r.content}`));
```

### Workflows

```typescript
const run = await client.workflows.execute('wf_abc123', {
  topic: 'machine learning',
  format: 'summary',
});
console.log(`Status: ${run.status}`);
```

### Account & Usage

```typescript
const usage = await client.account.usage();
console.log(`Credits remaining: ${usage.credits_remaining}`);

const models = await client.account.models();
models.forEach((m) => console.log(`${m.name} (${m.engine})`));
```

## Error Handling

```typescript
import { OupiClient, OupiAuthError, OupiCreditsError, OupiRateLimitError } from '@oupi/sdk';

try {
  const response = await client.chat.create({ model: 'gpt-4o', messages });
} catch (e) {
  if (e instanceof OupiAuthError) {
    console.error('Invalid token');
  } else if (e instanceof OupiCreditsError) {
    console.error('Out of credits — upgrade at https://app.oupi.ai/pricing');
  } else if (e instanceof OupiRateLimitError) {
    console.error(`Rate limited — retry after ${e.retryAfter}s`);
  }
}
```

All 429 and 5xx errors are automatically retried with exponential backoff (3 attempts).

## Supported Models

| Provider | Models |
|----------|--------|
| OpenAI | gpt-4o, gpt-4o-mini, o1, o3, gpt-5 |
| Anthropic | claude-sonnet-4-5, claude-opus-4-5, claude-haiku |
| Google | gemini-2.0-flash, gemini-2.5-pro |
| DeepSeek | deepseek-chat, deepseek-reasoner |
| xAI | grok-2, grok-3 |
| Meta | llama-3.3-70b |
| Mistral | mistral-large, codestral |

## Configuration

```typescript
const client = new OupiClient({
  apiKey: 'your-token',
  baseUrl: 'https://api.oupi.ai/v1', // default
  timeout: 60000,                      // ms, default 60000
  maxRetries: 3,                       // retry on 429/5xx, default 3
});
```

## Framework Examples

### Express.js

```typescript
import express from 'express';
import { OupiClient } from '@oupi/sdk';

const app = express();
const client = new OupiClient({ apiKey: process.env.OUPI_API_KEY });

app.post('/api/chat', async (req, res) => {
  const response = await client.chat.create({
    model: 'gpt-4o-mini',
    messages: req.body.messages,
  });
  res.json(response);
});
```

### Next.js (Server Action)

```typescript
'use server';
import { OupiClient } from '@oupi/sdk';

const client = new OupiClient({ apiKey: process.env.OUPI_API_KEY });

export async function chat(messages) {
  return client.chat.create({ model: 'gpt-4o-mini', messages });
}
```

## Resources

- [OUPI Dashboard](https://app.oupi.ai) — Get your API token
- [API Documentation](https://docs.oupi.ai) — Full endpoint reference
- [Status Page](https://status.oupi.ai) — Service availability

## License

MIT — see [LICENSE](LICENSE) for details.

---

Built with ❤️ by [OUPI Technologies SAS](https://oupi.ai) — European AI Platform
