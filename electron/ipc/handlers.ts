import { ipcMain, dialog, shell, app } from 'electron';
import { getMainWindow, getScheduler } from '../main';
import { SecureStore } from '../services/store';
import { PlaywrightService } from '../services/playwright';
import { RecorderService } from '../services/recorder';
import { TerminalService } from '../services/terminal';
import { AIService } from '../services/ai';
import { WorkflowService } from '../services/workflow';
import { SchedulerService } from '../services/scheduler-service';
import { Database } from '../services/database';
import fs from 'fs/promises';
import path from 'path';

const store = new SecureStore();
const playwrightService = new PlaywrightService();
const recorderService = new RecorderService(playwrightService);
const terminalService = new TerminalService();
const aiService = new AIService(store);
const workflowService = new WorkflowService(playwrightService, terminalService, aiService);
const schedulerService = new SchedulerService();

export function setupIpcHandlers() {
  // =====================
  // Settings & API Keys
  // =====================
  
  ipcMain.handle('settings:get', async () => {
    return store.getSettings();
  });

  ipcMain.handle('settings:save', async (_, settings) => {
    store.saveSettings(settings);
  });

  ipcMain.handle('apikey:get', async (_, provider: string) => {
    return store.getApiKey(provider as 'openai' | 'anthropic');
  });

  ipcMain.handle('apikey:set', async (_, provider: string, key: string) => {
    store.setApiKey(provider as 'openai' | 'anthropic', key);
  });

  ipcMain.handle('apikey:delete', async (_, provider: string) => {
    store.deleteApiKey(provider as 'openai' | 'anthropic');
  });

  // =====================
  // Workflows
  // =====================

  ipcMain.handle('workflow:list', async () => {
    return Database.getWorkflows();
  });

  ipcMain.handle('workflow:get', async (_, id: string) => {
    return Database.getWorkflow(id);
  });

  ipcMain.handle('workflow:create', async (_, data) => {
    const workflow = await Database.createWorkflow(data);
    return workflow;
  });

  ipcMain.handle('workflow:update', async (_, id: string, data) => {
    return Database.updateWorkflow(id, data);
  });

  ipcMain.handle('workflow:delete', async (_, id: string) => {
    await Database.deleteWorkflow(id);
  });

  ipcMain.handle('workflow:run', async (_, id: string) => {
    const workflow = await Database.getWorkflow(id);
    if (!workflow) throw new Error('Workflow not found');
    
    const run = await workflowService.run(workflow, (event) => {
      getMainWindow()?.webContents.send('workflow:event', event);
    });
    
    return run;
  });

  ipcMain.handle('workflow:stop', async (_, runId: string) => {
    await workflowService.stop(runId);
  });

  ipcMain.handle('workflow:runs', async (_, workflowId: string) => {
    return Database.getWorkflowRuns(workflowId);
  });

  // =====================
  // Recording
  // =====================

  ipcMain.handle('recording:start', async (_, options) => {
    const sessionId = await recorderService.start(options);
    
    // Forward recording events to renderer
    recorderService.on(sessionId, 'event', (event) => {
      getMainWindow()?.webContents.send('recording:event', sessionId, event);
    });
    
    return sessionId;
  });

  ipcMain.handle('recording:stop', async (_, sessionId: string) => {
    const result = await recorderService.stop(sessionId);
    return result;
  });

  ipcMain.handle('recording:pause', async (_, sessionId: string) => {
    recorderService.pause(sessionId);
  });

  ipcMain.handle('recording:resume', async (_, sessionId: string) => {
    recorderService.resume(sessionId);
  });

  ipcMain.handle('recording:status', async (_, sessionId: string) => {
    return recorderService.getStatus(sessionId);
  });

  // =====================
  // Browser Automation
  // =====================

  ipcMain.handle('browser:launch', async (_, options) => {
    const browserId = await playwrightService.launch(options);
    return browserId;
  });

  ipcMain.handle('browser:close', async (_, browserId: string) => {
    await playwrightService.close(browserId);
  });

  ipcMain.handle('browser:navigate', async (_, browserId: string, url: string) => {
    await playwrightService.navigate(browserId, url);
  });

  ipcMain.handle('browser:screenshot', async (_, browserId: string) => {
    return playwrightService.screenshot(browserId);
  });

  ipcMain.handle('browser:snapshot', async (_, browserId: string) => {
    return playwrightService.getSnapshot(browserId);
  });

  ipcMain.handle('browser:action', async (_, browserId: string, action) => {
    return playwrightService.executeAction(browserId, action);
  });

  ipcMain.handle('browser:inject-recorder', async (_, browserId: string) => {
    await playwrightService.injectRecorderScript(browserId);
  });

  // =====================
  // Terminal
  // =====================

  ipcMain.handle('terminal:create', async (_, options) => {
    const terminalId = terminalService.create(options);
    
    terminalService.on(terminalId, 'data', (data) => {
      getMainWindow()?.webContents.send('terminal:data', terminalId, data);
    });
    
    terminalService.on(terminalId, 'exit', (code) => {
      getMainWindow()?.webContents.send('terminal:exit', terminalId, code);
    });
    
    return terminalId;
  });

  ipcMain.handle('terminal:write', async (_, terminalId: string, data: string) => {
    terminalService.write(terminalId, data);
  });

  ipcMain.handle('terminal:resize', async (_, terminalId: string, cols: number, rows: number) => {
    terminalService.resize(terminalId, cols, rows);
  });

  ipcMain.handle('terminal:close', async (_, terminalId: string) => {
    terminalService.close(terminalId);
  });

  // =====================
  // AI
  // =====================

  ipcMain.handle('ai:analyze', async (_, prompt: string, context) => {
    return aiService.analyze(prompt, context);
  });

  ipcMain.handle('ai:generate-workflow', async (_, recording) => {
    return aiService.generateWorkflow(recording);
  });

  ipcMain.handle('ai:chat', async (_, messages, options) => {
    return aiService.chat(messages, options);
  });

  ipcMain.handle('ai:stream-start', async (event, messages, options) => {
    const streamId = crypto.randomUUID();
    
    (async () => {
      try {
        for await (const chunk of aiService.streamChat(messages, options)) {
          getMainWindow()?.webContents.send('ai:stream-chunk', streamId, chunk);
        }
        getMainWindow()?.webContents.send('ai:stream-end', streamId);
      } catch (error: any) {
        getMainWindow()?.webContents.send('ai:stream-error', streamId, error.message);
      }
    })();
    
    return streamId;
  });

  // =====================
  // Scheduler
  // =====================

  ipcMain.handle('scheduler:list', async () => {
    return schedulerService.getSchedules();
  });

  ipcMain.handle('scheduler:create', async (_, data) => {
    const schedule = await schedulerService.create(data);
    getScheduler()?.reload();
    return schedule;
  });

  ipcMain.handle('scheduler:update', async (_, id: string, data) => {
    const schedule = await schedulerService.update(id, data);
    getScheduler()?.reload();
    return schedule;
  });

  ipcMain.handle('scheduler:delete', async (_, id: string) => {
    await schedulerService.delete(id);
    getScheduler()?.reload();
  });

  ipcMain.handle('scheduler:enable', async (_, id: string) => {
    await schedulerService.enable(id);
    getScheduler()?.reload();
  });

  ipcMain.handle('scheduler:disable', async (_, id: string) => {
    await schedulerService.disable(id);
    getScheduler()?.reload();
  });

  ipcMain.handle('scheduler:run-now', async (_, id: string) => {
    return schedulerService.runNow(id);
  });

  // =====================
  // File System
  // =====================

  ipcMain.handle('fs:select-file', async (_, options) => {
    const result = await dialog.showOpenDialog(getMainWindow()!, {
      title: options?.title || 'Select File',
      filters: options?.filters,
      defaultPath: options?.defaultPath,
      properties: ['openFile'],
    });
    return result.canceled ? null : result.filePaths[0];
  });

  ipcMain.handle('fs:select-folder', async () => {
    const result = await dialog.showOpenDialog(getMainWindow()!, {
      properties: ['openDirectory'],
    });
    return result.canceled ? null : result.filePaths[0];
  });

  ipcMain.handle('fs:read-file', async (_, filePath: string) => {
    return fs.readFile(filePath, 'utf-8');
  });

  ipcMain.handle('fs:write-file', async (_, filePath: string, content: string) => {
    await fs.writeFile(filePath, content, 'utf-8');
  });

  ipcMain.handle('fs:exists', async (_, filePath: string) => {
    try {
      await fs.access(filePath);
      return true;
    } catch {
      return false;
    }
  });

  ipcMain.handle('fs:list-dir', async (_, dirPath: string) => {
    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    const result = await Promise.all(
      entries.map(async (entry) => {
        const fullPath = path.join(dirPath, entry.name);
        const stats = await fs.stat(fullPath);
        return {
          name: entry.name,
          path: fullPath,
          isDirectory: entry.isDirectory(),
          size: stats.size,
          modifiedAt: stats.mtime,
        };
      })
    );
    return result;
  });

  // =====================
  // App
  // =====================

  ipcMain.handle('app:version', () => {
    return app.getVersion();
  });

  ipcMain.handle('app:open-external', async (_, url: string) => {
    await shell.openExternal(url);
  });

  ipcMain.handle('app:show-in-folder', async (_, filePath: string) => {
    shell.showItemInFolder(filePath);
  });
}
