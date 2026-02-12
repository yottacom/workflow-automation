import Anthropic from '@anthropic-ai/sdk';
import OpenAI from 'openai';
import { SecureStore } from './store';

interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

interface ChatOptions {
  provider?: 'openai' | 'anthropic';
  model?: string;
  temperature?: number;
  maxTokens?: number;
}

interface AIContext {
  screenshot?: string;
  dom?: any;
  previousActions?: any[];
  variables?: Record<string, any>;
}

interface RecordingResult {
  id: string;
  events: any[];
  duration: number;
  startUrl: string;
  snapshots: any[];
}

interface WorkflowDefinition {
  name: string;
  description: string;
  steps: WorkflowStep[];
  variables: Record<string, any>;
}

interface WorkflowStep {
  id: string;
  type: 'browser' | 'terminal' | 'file' | 'ai' | 'wait' | 'condition';
  action: string;
  params: Record<string, any>;
  description: string;
  timeout?: number;
  retries?: number;
  continueOnError?: boolean;
}

export class AIService {
  private store: SecureStore;
  private anthropicClient: Anthropic | null = null;
  private openaiClient: OpenAI | null = null;

  constructor(store: SecureStore) {
    this.store = store;
  }

  private getAnthropicClient(): Anthropic {
    if (!this.anthropicClient) {
      const apiKey = this.store.getApiKey('anthropic');
      if (!apiKey) throw new Error('Anthropic API key not configured');
      this.anthropicClient = new Anthropic({ apiKey });
    }
    return this.anthropicClient;
  }

  private getOpenAIClient(): OpenAI {
    if (!this.openaiClient) {
      const apiKey = this.store.getApiKey('openai');
      if (!apiKey) throw new Error('OpenAI API key not configured');
      this.openaiClient = new OpenAI({ apiKey });
    }
    return this.openaiClient;
  }

  async chat(messages: ChatMessage[], options: ChatOptions = {}): Promise<string> {
    const settings = this.store.getSettings();
    const provider = options.provider || settings.defaultProvider;
    const model = options.model || settings.defaultModel;

    if (provider === 'anthropic') {
      return this.chatAnthropic(messages, { ...options, model });
    } else {
      return this.chatOpenAI(messages, { ...options, model });
    }
  }

  private async chatAnthropic(messages: ChatMessage[], options: ChatOptions): Promise<string> {
    const client = this.getAnthropicClient();

    // Convert messages format
    const systemMessage = messages.find(m => m.role === 'system');
    const conversationMessages = messages
      .filter(m => m.role !== 'system')
      .map(m => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      }));

    const response = await client.messages.create({
      model: options.model || 'claude-sonnet-4-20250514',
      max_tokens: options.maxTokens || 4096,
      temperature: options.temperature,
      system: systemMessage?.content,
      messages: conversationMessages,
    });

    const textBlock = response.content.find(block => block.type === 'text');
    return textBlock?.type === 'text' ? textBlock.text : '';
  }

  private async chatOpenAI(messages: ChatMessage[], options: ChatOptions): Promise<string> {
    const client = this.getOpenAIClient();

    const response = await client.chat.completions.create({
      model: options.model || 'gpt-4o',
      messages: messages.map(m => ({
        role: m.role,
        content: m.content,
      })),
      max_tokens: options.maxTokens || 4096,
      temperature: options.temperature,
    });

    return response.choices[0]?.message?.content || '';
  }

  async *streamChat(messages: ChatMessage[], options: ChatOptions = {}): AsyncIterable<string> {
    const settings = this.store.getSettings();
    const provider = options.provider || settings.defaultProvider;

    if (provider === 'anthropic') {
      yield* this.streamAnthropic(messages, options);
    } else {
      yield* this.streamOpenAI(messages, options);
    }
  }

  private async *streamAnthropic(messages: ChatMessage[], options: ChatOptions): AsyncIterable<string> {
    const client = this.getAnthropicClient();

    const systemMessage = messages.find(m => m.role === 'system');
    const conversationMessages = messages
      .filter(m => m.role !== 'system')
      .map(m => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      }));

    const stream = await client.messages.stream({
      model: options.model || 'claude-sonnet-4-20250514',
      max_tokens: options.maxTokens || 4096,
      temperature: options.temperature,
      system: systemMessage?.content,
      messages: conversationMessages,
    });

    for await (const event of stream) {
      if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
        yield event.delta.text;
      }
    }
  }

  private async *streamOpenAI(messages: ChatMessage[], options: ChatOptions): AsyncIterable<string> {
    const client = this.getOpenAIClient();

    const stream = await client.chat.completions.create({
      model: options.model || 'gpt-4o',
      messages: messages.map(m => ({
        role: m.role,
        content: m.content,
      })),
      max_tokens: options.maxTokens || 4096,
      temperature: options.temperature,
      stream: true,
    });

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content;
      if (content) yield content;
    }
  }

  async analyze(prompt: string, context?: AIContext): Promise<string> {
    const systemPrompt = `You are an AI assistant that helps analyze and understand user actions and automation workflows.
You have access to:
- Screenshots of the current page state
- DOM snapshots with accessibility tree
- Previous actions taken
- User-defined variables

Provide clear, concise analysis and suggestions.`;

    let userContent = prompt;

    if (context?.dom) {
      userContent += `\n\nCurrent DOM Snapshot:\nURL: ${context.dom.url}\nTitle: ${context.dom.title}\nAccessibility Tree:\n${JSON.stringify(context.dom.accessibilityTree, null, 2)}`;
    }

    if (context?.previousActions) {
      userContent += `\n\nPrevious Actions:\n${JSON.stringify(context.previousActions, null, 2)}`;
    }

    if (context?.variables) {
      userContent += `\n\nVariables:\n${JSON.stringify(context.variables, null, 2)}`;
    }

    const messages: ChatMessage[] = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userContent },
    ];

    return this.chat(messages);
  }

  async generateWorkflow(recording: RecordingResult): Promise<WorkflowDefinition> {
    const systemPrompt = `You are an expert at converting user actions into reusable automation workflows.

Given a recording of user interactions, generate a structured workflow definition.

The workflow should:
1. Be robust and handle variations (use flexible selectors)
2. Include appropriate waits between actions
3. Handle potential errors gracefully
4. Be human-readable with clear descriptions

Output format (JSON):
{
  "name": "Workflow Name",
  "description": "What this workflow does",
  "steps": [
    {
      "id": "unique-id",
      "type": "browser|terminal|file|ai|wait|condition",
      "action": "action-name",
      "params": { ... },
      "description": "Human-readable description",
      "timeout": 30000,
      "retries": 2,
      "continueOnError": false
    }
  ],
  "variables": {
    "variableName": "defaultValue"
  }
}

Step types:
- browser: click, type, navigate, screenshot, scroll, select, waitForElement
- terminal: execute (run shell command)
- file: read, write, move, delete, download
- ai: analyze (use AI to make decisions)
- wait: delay (wait for specified time)
- condition: if (conditional branching based on element presence or value)`;

    const userContent = `Convert this recording into a workflow:

Recording ID: ${recording.id}
Start URL: ${recording.startUrl}
Duration: ${recording.duration}ms

Events:
${JSON.stringify(recording.events, null, 2)}

DOM Snapshots available: ${recording.snapshots.length}

Generate a clean, reusable workflow. Focus on the essential actions and use robust selectors.`;

    const messages: ChatMessage[] = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userContent },
    ];

    const response = await this.chat(messages);

    // Parse JSON from response
    try {
      // Extract JSON from response (it might be wrapped in markdown)
      const jsonMatch = response.match(/```(?:json)?\s*([\s\S]*?)```/) || [null, response];
      const jsonStr = jsonMatch[1] || response;
      return JSON.parse(jsonStr.trim());
    } catch (error) {
      throw new Error(`Failed to parse workflow definition: ${error}`);
    }
  }

  async suggestNextAction(context: AIContext): Promise<{ action: string; reasoning: string }> {
    const systemPrompt = `You are an AI assistant helping with browser automation.
Based on the current page state and previous actions, suggest the next action to take.

Respond in JSON format:
{
  "action": "Description of the action to take",
  "selector": "CSS or XPath selector if applicable",
  "value": "Value to input if applicable",
  "reasoning": "Why this action is suggested"
}`;

    let userContent = 'Current state:\n';

    if (context.dom) {
      userContent += `URL: ${context.dom.url}\nTitle: ${context.dom.title}\n`;
      userContent += `Accessibility Tree:\n${JSON.stringify(context.dom.accessibilityTree?.slice(0, 50), null, 2)}\n`;
    }

    if (context.previousActions?.length) {
      userContent += `\nRecent actions:\n${JSON.stringify(context.previousActions.slice(-5), null, 2)}`;
    }

    const messages: ChatMessage[] = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userContent },
    ];

    const response = await this.chat(messages);

    try {
      const jsonMatch = response.match(/```(?:json)?\s*([\s\S]*?)```/) || [null, response];
      return JSON.parse((jsonMatch[1] || response).trim());
    } catch {
      return { action: response, reasoning: 'Could not parse structured response' };
    }
  }

  async analyzeDownloadedFile(filePath: string, fileContent: string): Promise<string> {
    const systemPrompt = `You are an AI assistant that analyzes files downloaded during automation workflows.
Provide a summary of the file contents and extract any relevant data.`;

    const userContent = `Analyze this file:
Path: ${filePath}
Content (first 10000 chars):
${fileContent.slice(0, 10000)}

Provide:
1. File type and format
2. Summary of contents
3. Key data points extracted
4. Any issues or anomalies`;

    const messages: ChatMessage[] = [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userContent },
    ];

    return this.chat(messages);
  }

  // Invalidate cached clients when API keys change
  invalidateClients(): void {
    this.anthropicClient = null;
    this.openaiClient = null;
  }
}
