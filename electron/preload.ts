import { contextBridge, ipcRenderer, IpcRendererEvent } from 'electron';

// Type definitions for the API
export interface WorkflowAPI {
  // Settings & API Keys
  getSettings: () => Promise<Settings>;
  saveSettings: (settings: Partial<Settings>) => Promise<void>;
  getApiKey: (provider: 'openai' | 'anthropic') => Promise<string | null>;
  setApiKey: (provider: 'openai' | 'anthropic', key: string) => Promise<void>;
  deleteApiKey: (provider: 'openai' | 'anthropic') => Promise<void>;

  // Workflows
  getWorkflows: () => Promise<Workflow[]>;
  getWorkflow: (id: string) => Promise<Workflow | null>;
  createWorkflow: (data: CreateWorkflowData) => Promise<Workflow>;
  updateWorkflow: (id: string, data: Partial<Workflow>) => Promise<Workflow>;
  deleteWorkflow: (id: string) => Promise<void>;
  runWorkflow: (id: string) => Promise<WorkflowRun>;
  stopWorkflow: (runId: string) => Promise<void>;
  getWorkflowRuns: (workflowId: string) => Promise<WorkflowRun[]>;

  // Recording
  startRecording: (options?: RecordingOptions) => Promise<string>;
  stopRecording: (sessionId: string) => Promise<RecordingResult>;
  pauseRecording: (sessionId: string) => Promise<void>;
  resumeRecording: (sessionId: string) => Promise<void>;
  getRecordingStatus: (sessionId: string) => Promise<RecordingStatus>;

  // Browser Automation
  browser: {
    launch: (options?: BrowserLaunchOptions) => Promise<string>;
    close: (browserId: string) => Promise<void>;
    navigate: (browserId: string, url: string) => Promise<void>;
    screenshot: (browserId: string) => Promise<string>;
    getSnapshot: (browserId: string) => Promise<DOMSnapshot>;
    executeAction: (browserId: string, action: BrowserAction) => Promise<ActionResult>;
    injectRecorder: (browserId: string) => Promise<void>;
  };

  // Terminal
  terminal: {
    create: (options?: TerminalOptions) => Promise<string>;
    write: (terminalId: string, data: string) => Promise<void>;
    resize: (terminalId: string, cols: number, rows: number) => Promise<void>;
    close: (terminalId: string) => Promise<void>;
    onData: (callback: (terminalId: string, data: string) => void) => () => void;
    onExit: (callback: (terminalId: string, code: number) => void) => () => void;
  };

  // AI
  ai: {
    analyze: (prompt: string, context?: AIContext) => Promise<string>;
    generateWorkflow: (recording: RecordingResult) => Promise<WorkflowDefinition>;
    chat: (messages: ChatMessage[], options?: ChatOptions) => Promise<string>;
    stream: (messages: ChatMessage[], options?: ChatOptions) => AsyncIterable<string>;
  };

  // Scheduler
  scheduler: {
    getSchedules: () => Promise<Schedule[]>;
    createSchedule: (data: CreateScheduleData) => Promise<Schedule>;
    updateSchedule: (id: string, data: Partial<Schedule>) => Promise<Schedule>;
    deleteSchedule: (id: string) => Promise<void>;
    enableSchedule: (id: string) => Promise<void>;
    disableSchedule: (id: string) => Promise<void>;
    runNow: (id: string) => Promise<WorkflowRun>;
  };

  // File System
  fs: {
    selectFile: (options?: FileDialogOptions) => Promise<string | null>;
    selectFolder: () => Promise<string | null>;
    readFile: (path: string) => Promise<string>;
    writeFile: (path: string, content: string) => Promise<void>;
    exists: (path: string) => Promise<boolean>;
    listDir: (path: string) => Promise<FileInfo[]>;
  };

  // App
  app: {
    getVersion: () => Promise<string>;
    getPlatform: () => string;
    openExternal: (url: string) => Promise<void>;
    showInFolder: (path: string) => Promise<void>;
  };

  // Events
  on: (channel: string, callback: (...args: any[]) => void) => () => void;
  once: (channel: string, callback: (...args: any[]) => void) => void;
}

// Expose API to renderer
contextBridge.exposeInMainWorld('workflow', {
  // Settings & API Keys
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (settings: any) => ipcRenderer.invoke('settings:save', settings),
  getApiKey: (provider: string) => ipcRenderer.invoke('apikey:get', provider),
  setApiKey: (provider: string, key: string) => ipcRenderer.invoke('apikey:set', provider, key),
  deleteApiKey: (provider: string) => ipcRenderer.invoke('apikey:delete', provider),

  // Workflows
  getWorkflows: () => ipcRenderer.invoke('workflow:list'),
  getWorkflow: (id: string) => ipcRenderer.invoke('workflow:get', id),
  createWorkflow: (data: any) => ipcRenderer.invoke('workflow:create', data),
  updateWorkflow: (id: string, data: any) => ipcRenderer.invoke('workflow:update', id, data),
  deleteWorkflow: (id: string) => ipcRenderer.invoke('workflow:delete', id),
  runWorkflow: (id: string) => ipcRenderer.invoke('workflow:run', id),
  stopWorkflow: (runId: string) => ipcRenderer.invoke('workflow:stop', runId),
  getWorkflowRuns: (workflowId: string) => ipcRenderer.invoke('workflow:runs', workflowId),

  // Recording
  startRecording: (options?: any) => ipcRenderer.invoke('recording:start', options),
  stopRecording: (sessionId: string) => ipcRenderer.invoke('recording:stop', sessionId),
  pauseRecording: (sessionId: string) => ipcRenderer.invoke('recording:pause', sessionId),
  resumeRecording: (sessionId: string) => ipcRenderer.invoke('recording:resume', sessionId),
  getRecordingStatus: (sessionId: string) => ipcRenderer.invoke('recording:status', sessionId),

  // Browser Automation
  browser: {
    launch: (options?: any) => ipcRenderer.invoke('browser:launch', options),
    close: (browserId: string) => ipcRenderer.invoke('browser:close', browserId),
    navigate: (browserId: string, url: string) => ipcRenderer.invoke('browser:navigate', browserId, url),
    screenshot: (browserId: string) => ipcRenderer.invoke('browser:screenshot', browserId),
    getSnapshot: (browserId: string) => ipcRenderer.invoke('browser:snapshot', browserId),
    executeAction: (browserId: string, action: any) => ipcRenderer.invoke('browser:action', browserId, action),
    injectRecorder: (browserId: string) => ipcRenderer.invoke('browser:inject-recorder', browserId),
  },

  // Terminal
  terminal: {
    create: (options?: any) => ipcRenderer.invoke('terminal:create', options),
    write: (terminalId: string, data: string) => ipcRenderer.invoke('terminal:write', terminalId, data),
    resize: (terminalId: string, cols: number, rows: number) => ipcRenderer.invoke('terminal:resize', terminalId, cols, rows),
    close: (terminalId: string) => ipcRenderer.invoke('terminal:close', terminalId),
    onData: (callback: (terminalId: string, data: string) => void) => {
      const handler = (_: IpcRendererEvent, terminalId: string, data: string) => callback(terminalId, data);
      ipcRenderer.on('terminal:data', handler);
      return () => ipcRenderer.removeListener('terminal:data', handler);
    },
    onExit: (callback: (terminalId: string, code: number) => void) => {
      const handler = (_: IpcRendererEvent, terminalId: string, code: number) => callback(terminalId, code);
      ipcRenderer.on('terminal:exit', handler);
      return () => ipcRenderer.removeListener('terminal:exit', handler);
    },
  },

  // AI
  ai: {
    analyze: (prompt: string, context?: any) => ipcRenderer.invoke('ai:analyze', prompt, context),
    generateWorkflow: (recording: any) => ipcRenderer.invoke('ai:generate-workflow', recording),
    chat: (messages: any[], options?: any) => ipcRenderer.invoke('ai:chat', messages, options),
    stream: async function* (messages: any[], options?: any) {
      const streamId = await ipcRenderer.invoke('ai:stream-start', messages, options);
      
      return new Promise((resolve, reject) => {
        const chunks: string[] = [];
        
        const onChunk = (_: IpcRendererEvent, id: string, chunk: string) => {
          if (id === streamId) chunks.push(chunk);
        };
        
        const onEnd = (_: IpcRendererEvent, id: string) => {
          if (id === streamId) {
            ipcRenderer.removeListener('ai:stream-chunk', onChunk);
            ipcRenderer.removeListener('ai:stream-end', onEnd);
            ipcRenderer.removeListener('ai:stream-error', onError);
            resolve(chunks.join(''));
          }
        };
        
        const onError = (_: IpcRendererEvent, id: string, error: string) => {
          if (id === streamId) {
            ipcRenderer.removeListener('ai:stream-chunk', onChunk);
            ipcRenderer.removeListener('ai:stream-end', onEnd);
            ipcRenderer.removeListener('ai:stream-error', onError);
            reject(new Error(error));
          }
        };
        
        ipcRenderer.on('ai:stream-chunk', onChunk);
        ipcRenderer.on('ai:stream-end', onEnd);
        ipcRenderer.on('ai:stream-error', onError);
      });
    },
  },

  // Scheduler
  scheduler: {
    getSchedules: () => ipcRenderer.invoke('scheduler:list'),
    createSchedule: (data: any) => ipcRenderer.invoke('scheduler:create', data),
    updateSchedule: (id: string, data: any) => ipcRenderer.invoke('scheduler:update', id, data),
    deleteSchedule: (id: string) => ipcRenderer.invoke('scheduler:delete', id),
    enableSchedule: (id: string) => ipcRenderer.invoke('scheduler:enable', id),
    disableSchedule: (id: string) => ipcRenderer.invoke('scheduler:disable', id),
    runNow: (id: string) => ipcRenderer.invoke('scheduler:run-now', id),
  },

  // File System
  fs: {
    selectFile: (options?: any) => ipcRenderer.invoke('fs:select-file', options),
    selectFolder: () => ipcRenderer.invoke('fs:select-folder'),
    readFile: (path: string) => ipcRenderer.invoke('fs:read-file', path),
    writeFile: (path: string, content: string) => ipcRenderer.invoke('fs:write-file', path, content),
    exists: (path: string) => ipcRenderer.invoke('fs:exists', path),
    listDir: (path: string) => ipcRenderer.invoke('fs:list-dir', path),
  },

  // App
  app: {
    getVersion: () => ipcRenderer.invoke('app:version'),
    getPlatform: () => process.platform,
    openExternal: (url: string) => ipcRenderer.invoke('app:open-external', url),
    showInFolder: (path: string) => ipcRenderer.invoke('app:show-in-folder', path),
  },

  // Events
  on: (channel: string, callback: (...args: any[]) => void) => {
    const handler = (_: IpcRendererEvent, ...args: any[]) => callback(...args);
    ipcRenderer.on(channel, handler);
    return () => ipcRenderer.removeListener(channel, handler);
  },
  once: (channel: string, callback: (...args: any[]) => void) => {
    ipcRenderer.once(channel, (_, ...args) => callback(...args));
  },
} as WorkflowAPI);

// Type declarations for renderer
declare global {
  interface Window {
    workflow: WorkflowAPI;
  }
}

// Types
interface Settings {
  theme: 'light' | 'dark' | 'system';
  defaultProvider: 'openai' | 'anthropic';
  defaultModel: string;
  autoSave: boolean;
  recordingQuality: 'low' | 'medium' | 'high';
  browserHeadless: boolean;
  terminalShell: string;
}

interface Workflow {
  id: string;
  name: string;
  description: string;
  steps: WorkflowStep[];
  createdAt: Date;
  updatedAt: Date;
  lastRunAt?: Date;
  status: 'draft' | 'active' | 'archived';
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

interface CreateWorkflowData {
  name: string;
  description?: string;
  steps?: WorkflowStep[];
}

interface WorkflowRun {
  id: string;
  workflowId: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  startedAt: Date;
  completedAt?: Date;
  error?: string;
  logs: RunLog[];
}

interface RunLog {
  timestamp: Date;
  stepId: string;
  level: 'info' | 'warn' | 'error';
  message: string;
  data?: any;
}

interface RecordingOptions {
  captureKeystrokes: boolean;
  captureMouse: boolean;
  captureDom: boolean;
  captureNetwork: boolean;
  captureConsole: boolean;
}

interface RecordingResult {
  id: string;
  events: RecordedEvent[];
  duration: number;
  startUrl: string;
  snapshots: DOMSnapshot[];
}

interface RecordedEvent {
  timestamp: number;
  type: 'click' | 'input' | 'keypress' | 'navigation' | 'scroll' | 'select' | 'focus' | 'blur';
  target: ElementSelector;
  data: any;
}

interface ElementSelector {
  xpath: string;
  css: string;
  text?: string;
  ariaLabel?: string;
  role?: string;
  attributes: Record<string, string>;
}

interface RecordingStatus {
  isRecording: boolean;
  isPaused: boolean;
  duration: number;
  eventCount: number;
}

interface BrowserLaunchOptions {
  headless?: boolean;
  url?: string;
  viewport?: { width: number; height: number };
  userAgent?: string;
  proxy?: string;
}

interface DOMSnapshot {
  timestamp: number;
  url: string;
  title: string;
  html: string;
  accessibilityTree: AccessibilityNode[];
}

interface AccessibilityNode {
  role: string;
  name: string;
  ref: string;
  children?: AccessibilityNode[];
  attributes?: Record<string, string>;
}

interface BrowserAction {
  type: 'click' | 'type' | 'press' | 'scroll' | 'select' | 'hover' | 'wait' | 'evaluate';
  selector?: string;
  ref?: string;
  text?: string;
  key?: string;
  x?: number;
  y?: number;
  script?: string;
  timeout?: number;
}

interface ActionResult {
  success: boolean;
  data?: any;
  error?: string;
  screenshot?: string;
}

interface TerminalOptions {
  cwd?: string;
  shell?: string;
  env?: Record<string, string>;
  cols?: number;
  rows?: number;
}

interface AIContext {
  screenshot?: string;
  dom?: DOMSnapshot;
  previousActions?: BrowserAction[];
  variables?: Record<string, any>;
}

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

interface WorkflowDefinition {
  name: string;
  description: string;
  steps: WorkflowStep[];
  variables: Record<string, any>;
}

interface Schedule {
  id: string;
  workflowId: string;
  name: string;
  cronExpression: string;
  timezone: string;
  enabled: boolean;
  lastRunAt?: Date;
  nextRunAt?: Date;
  createdAt: Date;
}

interface CreateScheduleData {
  workflowId: string;
  name: string;
  cronExpression: string;
  timezone?: string;
}

interface FileDialogOptions {
  title?: string;
  filters?: { name: string; extensions: string[] }[];
  defaultPath?: string;
}

interface FileInfo {
  name: string;
  path: string;
  isDirectory: boolean;
  size: number;
  modifiedAt: Date;
}
