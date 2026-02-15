/**
 * OUPI SDK for JavaScript/TypeScript
 * Unified access to 40+ AI models through one European-hosted API.
 *
 * @example
 * ```typescript
 * import { OupiClient } from '@oupi/sdk';
 *
 * const client = new OupiClient({ apiKey: 'your-token' });
 *
 * // Chat completion (OpenAI-compatible)
 * const response = await client.chat.create({
 *   model: 'gpt-4o-mini',
 *   messages: [{ role: 'user', content: 'Hello!' }]
 * });
 * console.log(response.choices[0].message.content);
 *
 * // Streaming
 * const stream = await client.chat.create({
 *   model: 'claude-sonnet-4-5-20250929',
 *   messages: [{ role: 'user', content: 'Tell me a story' }],
 *   stream: true
 * });
 * for await (const chunk of stream) {
 *   process.stdout.write(chunk);
 * }
 * ```
 */

import type {
  OupiConfig,
  ChatCompletionOptions,
  ChatCompletion,
  ChatMessage,
  GenerateOptions,
  ImageOptions,
  ImageResult,
  Template,
  Document,
  AIModel,
  UsageStats,
  KnowledgeBase,
  SearchResult,
  WorkflowRun,
  OupiErrorResponse,
} from './types';

// ═══════════════════════════════════════════════════════
// ERRORS
// ═══════════════════════════════════════════════════════

export class OupiError extends Error {
  statusCode?: number;
  response?: OupiErrorResponse;

  constructor(message: string, statusCode?: number, response?: OupiErrorResponse) {
    super(message);
    this.name = 'OupiError';
    this.statusCode = statusCode;
    this.response = response;
  }
}

export class OupiAuthError extends OupiError {
  constructor(message = 'Invalid or expired API token') {
    super(message, 401);
    this.name = 'OupiAuthError';
  }
}

export class OupiCreditsError extends OupiError {
  constructor(message = 'Insufficient credits') {
    super(message, 419);
    this.name = 'OupiCreditsError';
  }
}

export class OupiRateLimitError extends OupiError {
  retryAfter?: number;

  constructor(message = 'Rate limit exceeded', retryAfter?: number) {
    super(message, 429);
    this.name = 'OupiRateLimitError';
    this.retryAfter = retryAfter;
  }
}

// ═══════════════════════════════════════════════════════
// HTTP CLIENT
// ═══════════════════════════════════════════════════════

class HttpClient {
  private baseUrl: string;
  private apiKey: string;
  private timeout: number;
  private maxRetries: number;

  constructor(config: OupiConfig) {
    if (!config.apiKey) {
      throw new OupiAuthError('API key is required. Get yours at https://app.oupi.ai/api-keys');
    }
    this.apiKey = config.apiKey;
    this.baseUrl = (config.baseUrl || 'https://api.oupi.ai/v1').replace(/\/$/, '');
    this.timeout = config.timeout || 60000;
    this.maxRetries = config.maxRetries || 3;
  }

  private get headers(): Record<string, string> {
    return {
      Authorization: `Bearer ${this.apiKey}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': 'oupi-js/1.0.0',
    };
  }

  private handleError(status: number, body: any): never {
    const message = body?.message || body?.error || `HTTP ${status}`;
    if (status === 401 || status === 403) throw new OupiAuthError(message);
    if (status === 419) throw new OupiCreditsError(message);
    if (status === 429) throw new OupiRateLimitError(message, body?.retry_after);
    throw new OupiError(message, status, body);
  }

  async request(method: string, path: string, data?: any, params?: Record<string, any>): Promise<any> {
    let url = `${this.baseUrl}${path}`;
    if (params) {
      const qs = new URLSearchParams(
        Object.fromEntries(Object.entries(params).filter(([, v]) => v != null))
      );
      if (qs.toString()) url += `?${qs}`;
    }

    let lastError: Error | null = null;

    for (let attempt = 0; attempt < this.maxRetries; attempt++) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), this.timeout);

        const resp = await fetch(url, {
          method,
          headers: this.headers,
          body: data ? JSON.stringify(data) : undefined,
          signal: controller.signal,
        });

        clearTimeout(timer);

        if (!resp.ok) {
          const body = await resp.json().catch(() => ({}));
          if (resp.status === 429 || resp.status >= 500) {
            lastError = new OupiError(body?.message || `HTTP ${resp.status}`, resp.status, body);
            const wait = resp.status === 429
              ? parseFloat(resp.headers.get('Retry-After') || '0') * 1000 || 1000 * 2 ** attempt
              : 1000 * 2 ** attempt;
            await new Promise((r) => setTimeout(r, wait));
            continue;
          }
          this.handleError(resp.status, body);
        }

        const text = await resp.text();
        return text ? JSON.parse(text) : {};
      } catch (e: any) {
        if (e instanceof OupiError) throw e;
        if (e.name === 'AbortError') throw new OupiError('Request timeout', 408);
        lastError = e;
      }
    }

    throw lastError || new OupiError('Max retries exceeded');
  }

  get(path: string, params?: Record<string, any>) { return this.request('GET', path, undefined, params); }
  post(path: string, data?: any) { return this.request('POST', path, data); }
  put(path: string, data?: any) { return this.request('PUT', path, data); }
  patch(path: string, data?: any) { return this.request('PATCH', path, data); }
  del(path: string, data?: any) { return this.request('DELETE', path, data); }

  async *stream(path: string, data: any): AsyncGenerator<string> {
    const url = `${this.baseUrl}${path}`;
    const resp = await fetch(url, {
      method: 'POST',
      headers: { ...this.headers, Accept: 'text/event-stream' },
      body: JSON.stringify(data),
    });

    if (!resp.ok) {
      const body = await resp.json().catch(() => ({}));
      this.handleError(resp.status, body);
    }

    const reader = resp.body?.getReader();
    if (!reader) throw new OupiError('No response body for streaming');

    const decoder = new TextDecoder();
    let buffer = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('event: stop')) continue;

        if (trimmed.startsWith('data: ')) {
          const payload = trimmed.slice(6);
          if (payload === '[DONE]') return;

          try {
            const parsed = JSON.parse(payload);
            if (parsed.choices?.[0]?.delta?.content) {
              yield parsed.choices[0].delta.content;
            } else if (parsed.text) {
              yield parsed.text;
            } else {
              yield payload;
            }
          } catch {
            yield payload;
          }
        }
      }
    }
  }
}

// ═══════════════════════════════════════════════════════
// RESOURCE CLASSES
// ═══════════════════════════════════════════════════════

class ChatResource {
  constructor(private http: HttpClient) {}

  async create(options: ChatCompletionOptions): Promise<ChatCompletion | AsyncGenerator<string>> {
    const { system, stream, ...rest } = options;
    const payload: any = { ...rest, stream: stream || false };

    if (system) {
      payload.messages = [{ role: 'system', content: system }, ...payload.messages];
    }

    if (stream) return this.http.stream('/ai/chat', payload);
    return this.http.post('/ai/chat', payload) as Promise<ChatCompletion>;
  }

  async newConversation(categoryId = '1') {
    return this.http.post('/aichat/new-chat', { category_id: categoryId });
  }

  async sendMessage(converId: string, prompt: string, categoryId = '1') {
    return this.http.post('/aichat/chat/chat-send', { conver_id: converId, prompt, category_id: categoryId });
  }

  async recent() { return this.http.get('/aichat/recent-chats'); }
  async history(categorySlug: string) { return this.http.get(`/aichat/history/${categorySlug}`); }
  async deleteConversation(converId: string) { return this.http.del('/aichat/history', { conver_id: converId }); }
  async renameConversation(converId: string, title: string) { return this.http.patch('/aichat/history', { conver_id: converId, title }); }
}

class WriterResource {
  constructor(private http: HttpClient) {}

  async templates(): Promise<Template[]> {
    const data = await this.http.get('/aiwriter/openai-list');
    return Array.isArray(data) ? data : data.data || [];
  }

  async template(slug: string): Promise<Template> {
    return this.http.get(`/aiwriter/generator/${slug}`);
  }

  async generate(options: GenerateOptions) {
    const { templateSlug, fields, model, language, creativity, maxTokens, stream, ...rest } = options;
    const payload: any = {
      openai_id: templateSlug,
      language: language || 'fr',
      maximum_length: maxTokens || 2000,
      creativity: creativity || 0.7,
      ...fields,
      ...rest,
    };
    if (model) payload.model = model;
    if (stream) return this.http.stream('/aiwriter/generate-output', payload);
    return this.http.post('/aiwriter/generate', payload);
  }
}

class ImagesResource {
  constructor(private http: HttpClient) {}

  async models() { return this.http.get('/aiimage/versions'); }
  async checkAvailability() { return this.http.get('/aiimage/check-availability'); }

  async generate(options: ImageOptions): Promise<ImageResult[]> {
    const payload: any = {
      prompt: options.prompt,
      model: options.model || 'dall-e-3',
      size: options.size || '1024x1024',
      quality: options.quality || 'standard',
      n: options.n || 1,
    };
    if (options.negativePrompt) payload.negative_prompt = options.negativePrompt;

    const data = await this.http.post('/aiimage/generate-image', payload);
    return data.data || data.images || [data];
  }
}

class DocumentsResource {
  constructor(private http: HttpClient) {}

  async list(page = 1): Promise<Document[]> {
    const data = await this.http.get('/documents', { page });
    return data.data || data || [];
  }
  async get(id: string): Promise<Document> { return this.http.get(`/documents/${id}`); }
  async create(title: string, content: string) { return this.http.post('/documents', { title, content }); }
  async update(id: string, data: Partial<Document>) { return this.http.put(`/documents/${id}`, data); }
  async delete(id: string) { return this.http.del(`/documents/${id}`); }
}

class RAGResource {
  constructor(private http: HttpClient) {}

  async knowledgeBases(): Promise<KnowledgeBase[]> {
    const data = await this.http.get('/rag/knowledge-bases');
    return data.data || data || [];
  }
  async createKnowledgeBase(name: string) { return this.http.post('/rag/knowledge-bases', { name }); }
  async search(kbId: string, query: string, topK = 5): Promise<SearchResult[]> {
    const data = await this.http.post(`/rag/knowledge-bases/${kbId}/search`, { query, top_k: topK });
    return data.results || data || [];
  }
}

class WorkflowsResource {
  constructor(private http: HttpClient) {}

  async list() { return this.http.get('/workflows'); }
  async get(id: string) { return this.http.get(`/workflows/${id}`); }
  async create(name: string, steps: any[]) { return this.http.post('/workflows', { name, steps }); }
  async execute(id: string, inputs?: Record<string, any>): Promise<WorkflowRun> {
    return this.http.post(`/workflows/${id}/execute`, { inputs: inputs || {} });
  }
  async runStatus(workflowId: string, runId: string): Promise<WorkflowRun> {
    return this.http.get(`/workflows/${workflowId}/runs/${runId}`);
  }
}

class MCPResource {
  constructor(private http: HttpClient) {}

  async servers() { return this.http.get('/mcp/servers'); }
  async serverTools(serverId: string) { return this.http.get(`/mcp/servers/${serverId}/tools`); }
  async executeTool(serverId: string, toolName: string, args?: Record<string, any>) {
    return this.http.post(`/mcp/servers/${serverId}/tools/${toolName}`, { arguments: args || {} });
  }
}

class StudioResource {
  constructor(private http: HttpClient) {}

  async sessions() { return this.http.get('/studio/sessions'); }
  async createSession(data?: any) { return this.http.post('/studio/sessions', data || {}); }
  async status(sessionId: string) { return this.http.get(`/studio/sessions/${sessionId}/status`); }
}

class SocialResource {
  constructor(private http: HttpClient) {}

  async stats() { return this.http.get('/social/stats/monthly'); }
  async createPost(data: any) { return this.http.post('/social/posts', data); }
  async generateCampaign(topic: string, platforms?: string[], count = 5) {
    return this.http.post('/social/campaigns/generate', { topic, platforms: platforms || [], count });
  }
}

class AccountResource {
  constructor(private http: HttpClient) {}

  async me() { return this.http.get('/subscription/me'); }
  async usage(): Promise<UsageStats> { return this.http.get('/subscription/usage'); }
  async credits() { return this.http.get('/subscription/billing/credits'); }
  async subscription() { return this.http.get('/subscription/current'); }
  async models(): Promise<AIModel[]> {
    const data = await this.http.get('/models');
    return data.data || data || [];
  }
  async appSettings() { return this.http.get('/settings/app'); }
}

// ═══════════════════════════════════════════════════════
// MAIN CLIENT
// ═══════════════════════════════════════════════════════

export class OupiClient {
  readonly chat: ChatResource;
  readonly writer: WriterResource;
  readonly images: ImagesResource;
  readonly documents: DocumentsResource;
  readonly rag: RAGResource;
  readonly workflows: WorkflowsResource;
  readonly mcp: MCPResource;
  readonly studio: StudioResource;
  readonly social: SocialResource;
  readonly account: AccountResource;

  constructor(config: OupiConfig) {
    const http = new HttpClient(config);
    this.chat = new ChatResource(http);
    this.writer = new WriterResource(http);
    this.images = new ImagesResource(http);
    this.documents = new DocumentsResource(http);
    this.rag = new RAGResource(http);
    this.workflows = new WorkflowsResource(http);
    this.mcp = new MCPResource(http);
    this.studio = new StudioResource(http);
    this.social = new SocialResource(http);
    this.account = new AccountResource(http);
  }
}

// Re-export types
export type {
  OupiConfig,
  ChatCompletionOptions,
  ChatCompletion,
  ChatMessage,
  GenerateOptions,
  ImageOptions,
  ImageResult,
  Template,
  Document,
  AIModel,
  UsageStats,
  KnowledgeBase,
  SearchResult,
  WorkflowRun,
};
