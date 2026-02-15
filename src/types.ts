// ═══════════════════════════════════════════════════════
// OUPI SDK Types
// ═══════════════════════════════════════════════════════

export interface OupiConfig {
  apiKey: string;
  baseUrl?: string;
  timeout?: number;
  maxRetries?: number;
}

// Chat
export interface ChatMessage {
  role: "user" | "assistant" | "system";
  content: string;
}

export interface ChatCompletionOptions {
  model: string;
  messages: ChatMessage[];
  stream?: boolean;
  temperature?: number;
  max_tokens?: number;
  system?: string;
  [key: string]: any;
}

export interface ChatChoice {
  index: number;
  message: ChatMessage;
  finish_reason: string | null;
}

export interface TokenUsage {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
}

export interface ChatCompletion {
  id: string;
  model: string;
  choices: ChatChoice[];
  usage?: TokenUsage;
  created?: number;
}

export interface StreamChoice {
  index: number;
  delta: { role?: string; content?: string };
  finish_reason: string | null;
}

export interface ChatCompletionChunk {
  id: string;
  model: string;
  choices: StreamChoice[];
  created?: number;
}

// Writer
export interface Template {
  id: string;
  slug: string;
  title: string;
  description: string;
  category?: string;
  fields: Record<string, any>[];
}

export interface GenerateOptions {
  templateSlug: string;
  fields: Record<string, string>;
  model?: string;
  language?: string;
  creativity?: number;
  maxTokens?: number;
  stream?: boolean;
}

// Images
export interface ImageOptions {
  prompt: string;
  model?: string;
  size?: string;
  quality?: string;
  n?: number;
  negativePrompt?: string;
}

export interface ImageResult {
  url: string;
  revised_prompt?: string;
  model?: string;
}

// Documents
export interface Document {
  id: string;
  title: string;
  content: string;
  template?: string;
  created_at?: string;
}

// Models
export interface AIModel {
  id: string;
  name: string;
  engine: string;
  is_active: boolean;
  capabilities: string[];
}

// Usage
export interface UsageStats {
  words_used: number;
  words_limit: number;
  images_used: number;
  images_limit: number;
  credits_used: number;
  credits_remaining: number;
}

// RAG
export interface KnowledgeBase {
  id: string;
  name: string;
  document_count: number;
  status?: string;
}

export interface SearchResult {
  content: string;
  score: number;
  document_id?: string;
  metadata?: Record<string, any>;
}

// Workflows
export interface WorkflowRun {
  id: string;
  workflow_id: string;
  status: string;
  output?: string;
  started_at?: string;
  completed_at?: string;
}

// Errors
export interface OupiErrorResponse {
  message: string;
  errors?: Record<string, string[]>;
  [key: string]: any;
}
