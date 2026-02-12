import { v4 as uuid } from 'uuid';
import { PlaywrightService } from './playwright';
import { TerminalService } from './terminal';
import { AIService } from './ai';
import { Database } from './database';
import fs from 'fs/promises';
import path from 'path';

interface Workflow {
  id: string;
  name: string;
  description: string;
  steps: WorkflowStep[];
  variables?: Record<string, any>;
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

interface WorkflowRun {
  id: string;
  workflowId: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'cancelled';
  startedAt: Date;
  completedAt?: Date;
  error?: string;
  logs: RunLog[];
  currentStepIndex?: number;
}

interface RunLog {
  timestamp: Date;
  stepId: string;
  level: 'info' | 'warn' | 'error';
  message: string;
  data?: any;
}

interface WorkflowEvent {
  type: 'start' | 'step-start' | 'step-complete' | 'step-error' | 'complete' | 'error' | 'log';
  runId: string;
  stepId?: string;
  data?: any;
  error?: string;
  timestamp: Date;
}

export class WorkflowService {
  private playwrightService: PlaywrightService;
  private terminalService: TerminalService;
  private aiService: AIService;
  private activeRuns: Map<string, { cancelled: boolean; browserId?: string }> = new Map();

  constructor(
    playwrightService: PlaywrightService,
    terminalService: TerminalService,
    aiService: AIService
  ) {
    this.playwrightService = playwrightService;
    this.terminalService = terminalService;
    this.aiService = aiService;
  }

  async run(
    workflow: Workflow,
    onEvent: (event: WorkflowEvent) => void
  ): Promise<WorkflowRun> {
    const runId = uuid();
    const run: WorkflowRun = {
      id: runId,
      workflowId: workflow.id,
      status: 'pending',
      startedAt: new Date(),
      logs: [],
    };

    this.activeRuns.set(runId, { cancelled: false });

    // Save initial run state
    await Database.createWorkflowRun(run);

    // Start run
    run.status = 'running';
    onEvent({
      type: 'start',
      runId,
      timestamp: new Date(),
      data: { workflowName: workflow.name },
    });

    // Variables context
    const variables: Record<string, any> = { ...workflow.variables };
    let browserId: string | null = null;

    try {
      for (let i = 0; i < workflow.steps.length; i++) {
        const step = workflow.steps[i];
        run.currentStepIndex = i;

        // Check if cancelled
        if (this.activeRuns.get(runId)?.cancelled) {
          throw new Error('Workflow cancelled');
        }

        onEvent({
          type: 'step-start',
          runId,
          stepId: step.id,
          timestamp: new Date(),
          data: { description: step.description },
        });

        const log = (level: 'info' | 'warn' | 'error', message: string, data?: any) => {
          const logEntry: RunLog = {
            timestamp: new Date(),
            stepId: step.id,
            level,
            message,
            data,
          };
          run.logs.push(logEntry);
          onEvent({
            type: 'log',
            runId,
            stepId: step.id,
            timestamp: new Date(),
            data: logEntry,
          });
        };

        let retries = step.retries || 0;
        let success = false;
        let lastError: Error | null = null;

        while (retries >= 0 && !success) {
          try {
            const result = await this.executeStep(step, variables, browserId, log);
            
            // Store result in variables
            if (result !== undefined) {
              variables[`step_${step.id}_result`] = result;
            }

            // Keep track of browser if launched
            if (step.type === 'browser' && step.action === 'launch' && typeof result === 'string') {
              browserId = result;
              this.activeRuns.set(runId, { cancelled: false, browserId });
            }

            success = true;
            onEvent({
              type: 'step-complete',
              runId,
              stepId: step.id,
              timestamp: new Date(),
              data: { result },
            });
          } catch (error: any) {
            lastError = error;
            retries--;

            if (retries >= 0) {
              log('warn', `Step failed, retrying (${retries + 1} attempts left): ${error.message}`);
              await this.delay(1000);
            }
          }
        }

        if (!success) {
          if (step.continueOnError) {
            log('warn', `Step failed but continuing: ${lastError?.message}`);
            onEvent({
              type: 'step-error',
              runId,
              stepId: step.id,
              timestamp: new Date(),
              error: lastError?.message,
            });
          } else {
            throw lastError;
          }
        }
      }

      // Success
      run.status = 'completed';
      run.completedAt = new Date();
      
      onEvent({
        type: 'complete',
        runId,
        timestamp: new Date(),
        data: { variables },
      });
    } catch (error: any) {
      run.status = 'failed';
      run.error = error.message;
      run.completedAt = new Date();

      onEvent({
        type: 'error',
        runId,
        timestamp: new Date(),
        error: error.message,
      });
    } finally {
      // Cleanup browser if we launched one
      if (browserId) {
        try {
          await this.playwrightService.close(browserId);
        } catch {}
      }

      this.activeRuns.delete(runId);
      await Database.updateWorkflowRun(runId, run);
    }

    return run;
  }

  async stop(runId: string): Promise<void> {
    const run = this.activeRuns.get(runId);
    if (run) {
      run.cancelled = true;
      
      // Close browser if active
      if (run.browserId) {
        try {
          await this.playwrightService.close(run.browserId);
        } catch {}
      }
    }
  }

  private async executeStep(
    step: WorkflowStep,
    variables: Record<string, any>,
    browserId: string | null,
    log: (level: 'info' | 'warn' | 'error', message: string, data?: any) => void
  ): Promise<any> {
    const timeout = step.timeout || 30000;

    // Replace variables in params
    const params = this.replaceVariables(step.params, variables);

    switch (step.type) {
      case 'browser':
        return this.executeBrowserStep(step.action, params, browserId, timeout, log);

      case 'terminal':
        return this.executeTerminalStep(step.action, params, log);

      case 'file':
        return this.executeFileStep(step.action, params, log);

      case 'ai':
        return this.executeAIStep(step.action, params, variables, browserId, log);

      case 'wait':
        return this.executeWaitStep(step.action, params, log);

      case 'condition':
        return this.executeConditionStep(step.action, params, variables, browserId, log);

      default:
        throw new Error(`Unknown step type: ${step.type}`);
    }
  }

  private async executeBrowserStep(
    action: string,
    params: Record<string, any>,
    browserId: string | null,
    timeout: number,
    log: (level: 'info' | 'warn' | 'error', message: string, data?: any) => void
  ): Promise<any> {
    switch (action) {
      case 'launch':
        log('info', 'Launching browser', params);
        return this.playwrightService.launch(params);

      case 'navigate':
        if (!browserId) throw new Error('No browser instance');
        log('info', `Navigating to ${params.url}`);
        await this.playwrightService.navigate(browserId, params.url);
        break;

      case 'click':
        if (!browserId) throw new Error('No browser instance');
        log('info', `Clicking ${params.selector || params.ref}`);
        return this.playwrightService.executeAction(browserId, {
          type: 'click',
          selector: params.selector,
          ref: params.ref,
          timeout,
        });

      case 'type':
        if (!browserId) throw new Error('No browser instance');
        log('info', `Typing into ${params.selector || params.ref}`);
        return this.playwrightService.executeAction(browserId, {
          type: 'type',
          selector: params.selector,
          ref: params.ref,
          text: params.text,
          timeout,
        });

      case 'press':
        if (!browserId) throw new Error('No browser instance');
        log('info', `Pressing key: ${params.key}`);
        return this.playwrightService.executeAction(browserId, {
          type: 'press',
          key: params.key,
        });

      case 'screenshot':
        if (!browserId) throw new Error('No browser instance');
        log('info', 'Taking screenshot');
        return this.playwrightService.screenshot(browserId);

      case 'waitForElement':
        if (!browserId) throw new Error('No browser instance');
        log('info', `Waiting for ${params.selector}`);
        return this.playwrightService.executeAction(browserId, {
          type: 'wait',
          selector: params.selector,
          timeout,
        });

      case 'scroll':
        if (!browserId) throw new Error('No browser instance');
        log('info', 'Scrolling');
        return this.playwrightService.executeAction(browserId, {
          type: 'scroll',
          x: params.x || 0,
          y: params.y || 500,
        });

      case 'select':
        if (!browserId) throw new Error('No browser instance');
        log('info', `Selecting ${params.value} from ${params.selector}`);
        return this.playwrightService.executeAction(browserId, {
          type: 'select',
          selector: params.selector,
          text: params.value,
          timeout,
        });

      case 'evaluate':
        if (!browserId) throw new Error('No browser instance');
        log('info', 'Evaluating script');
        return this.playwrightService.executeAction(browserId, {
          type: 'evaluate',
          script: params.script,
        });

      case 'snapshot':
        if (!browserId) throw new Error('No browser instance');
        log('info', 'Getting DOM snapshot');
        return this.playwrightService.getSnapshot(browserId);

      case 'download':
        if (!browserId) throw new Error('No browser instance');
        log('info', 'Waiting for download');
        return this.playwrightService.waitForDownload(browserId, async () => {
          if (params.clickSelector) {
            await this.playwrightService.executeAction(browserId!, {
              type: 'click',
              selector: params.clickSelector,
            });
          }
        });

      case 'upload':
        if (!browserId) throw new Error('No browser instance');
        log('info', `Uploading file to ${params.selector}`);
        await this.playwrightService.uploadFile(browserId, params.selector, params.files);
        break;

      default:
        throw new Error(`Unknown browser action: ${action}`);
    }
  }

  private async executeTerminalStep(
    action: string,
    params: Record<string, any>,
    log: (level: 'info' | 'warn' | 'error', message: string, data?: any) => void
  ): Promise<any> {
    switch (action) {
      case 'execute':
        log('info', `Executing command: ${params.command}`);
        const result = await this.terminalService.runCommand(
          params.command,
          { cwd: params.cwd, env: params.env },
          (data) => log('info', data)
        );
        
        if (result.exitCode !== 0 && !params.ignoreError) {
          throw new Error(`Command failed with exit code ${result.exitCode}`);
        }
        
        return result;

      default:
        throw new Error(`Unknown terminal action: ${action}`);
    }
  }

  private async executeFileStep(
    action: string,
    params: Record<string, any>,
    log: (level: 'info' | 'warn' | 'error', message: string, data?: any) => void
  ): Promise<any> {
    switch (action) {
      case 'read':
        log('info', `Reading file: ${params.path}`);
        return fs.readFile(params.path, params.encoding || 'utf-8');

      case 'write':
        log('info', `Writing file: ${params.path}`);
        await fs.writeFile(params.path, params.content, params.encoding || 'utf-8');
        break;

      case 'move':
        log('info', `Moving ${params.from} to ${params.to}`);
        await fs.rename(params.from, params.to);
        break;

      case 'delete':
        log('info', `Deleting: ${params.path}`);
        await fs.unlink(params.path);
        break;

      case 'mkdir':
        log('info', `Creating directory: ${params.path}`);
        await fs.mkdir(params.path, { recursive: true });
        break;

      case 'exists':
        try {
          await fs.access(params.path);
          return true;
        } catch {
          return false;
        }

      case 'list':
        log('info', `Listing directory: ${params.path}`);
        return fs.readdir(params.path);

      default:
        throw new Error(`Unknown file action: ${action}`);
    }
  }

  private async executeAIStep(
    action: string,
    params: Record<string, any>,
    variables: Record<string, any>,
    browserId: string | null,
    log: (level: 'info' | 'warn' | 'error', message: string, data?: any) => void
  ): Promise<any> {
    switch (action) {
      case 'analyze':
        log('info', 'Running AI analysis');
        const context: any = { variables };
        
        if (browserId) {
          context.dom = await this.playwrightService.getSnapshot(browserId);
        }
        
        return this.aiService.analyze(params.prompt, context);

      case 'decide':
        log('info', 'AI making decision');
        const response = await this.aiService.chat([
          { role: 'system', content: 'You are a decision-making assistant. Respond with only "true" or "false".' },
          { role: 'user', content: params.question },
        ]);
        return response.toLowerCase().includes('true');

      case 'extract':
        log('info', 'AI extracting data');
        const extractResponse = await this.aiService.chat([
          { role: 'system', content: 'Extract the requested data and return as JSON.' },
          { role: 'user', content: `${params.prompt}\n\nData:\n${params.data}` },
        ]);
        try {
          return JSON.parse(extractResponse);
        } catch {
          return extractResponse;
        }

      default:
        throw new Error(`Unknown AI action: ${action}`);
    }
  }

  private async executeWaitStep(
    action: string,
    params: Record<string, any>,
    log: (level: 'info' | 'warn' | 'error', message: string, data?: any) => void
  ): Promise<void> {
    switch (action) {
      case 'delay':
        const ms = params.ms || params.seconds * 1000 || 1000;
        log('info', `Waiting ${ms}ms`);
        await this.delay(ms);
        break;

      default:
        throw new Error(`Unknown wait action: ${action}`);
    }
  }

  private async executeConditionStep(
    action: string,
    params: Record<string, any>,
    variables: Record<string, any>,
    browserId: string | null,
    log: (level: 'info' | 'warn' | 'error', message: string, data?: any) => void
  ): Promise<boolean> {
    switch (action) {
      case 'if':
        log('info', 'Evaluating condition');
        
        if (params.elementExists && browserId) {
          const result = await this.playwrightService.executeAction(browserId, {
            type: 'wait',
            selector: params.elementExists,
            timeout: 5000,
          });
          return result.success;
        }
        
        if (params.variableEquals) {
          const [varName, expectedValue] = params.variableEquals.split('=');
          return variables[varName.trim()] === expectedValue.trim();
        }
        
        if (params.expression) {
          // Safe expression evaluation
          const fn = new Function('variables', `with(variables) { return ${params.expression} }`);
          return fn(variables);
        }
        
        return false;

      default:
        throw new Error(`Unknown condition action: ${action}`);
    }
  }

  private replaceVariables(obj: any, variables: Record<string, any>): any {
    if (typeof obj === 'string') {
      return obj.replace(/\{\{(\w+)\}\}/g, (_, key) => {
        return variables[key] !== undefined ? variables[key] : `{{${key}}}`;
      });
    }
    
    if (Array.isArray(obj)) {
      return obj.map(item => this.replaceVariables(item, variables));
    }
    
    if (typeof obj === 'object' && obj !== null) {
      const result: Record<string, any> = {};
      for (const [key, value] of Object.entries(obj)) {
        result[key] = this.replaceVariables(value, variables);
      }
      return result;
    }
    
    return obj;
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}
