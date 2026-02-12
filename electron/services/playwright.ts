import { chromium, Browser, BrowserContext, Page, ElementHandle } from 'playwright';
import { v4 as uuid } from 'uuid';
import path from 'path';
import { app } from 'electron';
import fs from 'fs/promises';

interface BrowserSession {
  id: string;
  browser: Browser;
  context: BrowserContext;
  page: Page;
  createdAt: Date;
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
  value?: string;
  description?: string;
  focused?: boolean;
  children?: AccessibilityNode[];
  boundingBox?: { x: number; y: number; width: number; height: number };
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

export class PlaywrightService {
  private sessions: Map<string, BrowserSession> = new Map();
  private recorderScriptPath: string;

  constructor() {
    // Path to recorder content script
    this.recorderScriptPath = app.isPackaged
      ? path.join(process.resourcesPath, 'content-scripts', 'recorder.js')
      : path.join(__dirname, '../../content-scripts/recorder.js');
  }

  async launch(options: BrowserLaunchOptions = {}): Promise<string> {
    const id = uuid();
    
    const browser = await chromium.launch({
      headless: options.headless ?? false,
      args: [
        '--disable-blink-features=AutomationControlled',
        '--disable-infobars',
        '--no-sandbox',
      ],
    });

    const context = await browser.newContext({
      viewport: options.viewport ?? { width: 1280, height: 800 },
      userAgent: options.userAgent ?? 
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      locale: 'en-US',
      timezoneId: 'America/New_York',
      ...(options.proxy ? { proxy: { server: options.proxy } } : {}),
    });

    // Disable webdriver detection
    await context.addInitScript(() => {
      Object.defineProperty(navigator, 'webdriver', { get: () => false });
    });

    const page = await context.newPage();

    // Navigate if URL provided
    if (options.url) {
      await page.goto(options.url, { waitUntil: 'domcontentloaded' });
    }

    this.sessions.set(id, {
      id,
      browser,
      context,
      page,
      createdAt: new Date(),
    });

    return id;
  }

  async close(browserId: string): Promise<void> {
    const session = this.sessions.get(browserId);
    if (!session) return;

    await session.browser.close();
    this.sessions.delete(browserId);
  }

  async closeAll(): Promise<void> {
    for (const [id] of this.sessions) {
      await this.close(id);
    }
  }

  async navigate(browserId: string, url: string): Promise<void> {
    const session = this.getSession(browserId);
    await session.page.goto(url, { waitUntil: 'domcontentloaded' });
  }

  async screenshot(browserId: string): Promise<string> {
    const session = this.getSession(browserId);
    const buffer = await session.page.screenshot({ type: 'png' });
    return buffer.toString('base64');
  }

  async getSnapshot(browserId: string): Promise<DOMSnapshot> {
    const session = this.getSession(browserId);
    const page = session.page;

    // Get accessibility tree
    const accessibilityTree = await this.buildAccessibilityTree(page);
    
    // Get page HTML
    const html = await page.content();
    
    return {
      timestamp: Date.now(),
      url: page.url(),
      title: await page.title(),
      html,
      accessibilityTree,
    };
  }

  private async buildAccessibilityTree(page: Page): Promise<AccessibilityNode[]> {
    // Use Playwright's accessibility snapshot
    const snapshot = await page.accessibility.snapshot({ interestingOnly: true });
    
    if (!snapshot) return [];

    let refCounter = 0;
    
    const processNode = (node: any): AccessibilityNode => {
      const ref = `e${refCounter++}`;
      
      const result: AccessibilityNode = {
        role: node.role || 'generic',
        name: node.name || '',
        ref,
        value: node.value,
        description: node.description,
        focused: node.focused,
      };

      if (node.children && node.children.length > 0) {
        result.children = node.children.map(processNode);
      }

      return result;
    };

    return snapshot.children ? snapshot.children.map(processNode) : [processNode(snapshot)];
  }

  async executeAction(browserId: string, action: BrowserAction): Promise<ActionResult> {
    const session = this.getSession(browserId);
    const page = session.page;
    const timeout = action.timeout ?? 30000;

    try {
      switch (action.type) {
        case 'click': {
          if (action.selector) {
            await page.click(action.selector, { timeout });
          } else if (action.x !== undefined && action.y !== undefined) {
            await page.mouse.click(action.x, action.y);
          } else if (action.ref) {
            const element = await this.findByRef(page, action.ref);
            if (element) await element.click();
            else throw new Error(`Element ref ${action.ref} not found`);
          }
          break;
        }

        case 'type': {
          if (!action.text) throw new Error('Text required for type action');
          
          if (action.selector) {
            await page.fill(action.selector, action.text, { timeout });
          } else if (action.ref) {
            const element = await this.findByRef(page, action.ref);
            if (element) await element.fill(action.text);
            else throw new Error(`Element ref ${action.ref} not found`);
          } else {
            // Type to currently focused element
            await page.keyboard.type(action.text);
          }
          break;
        }

        case 'press': {
          if (!action.key) throw new Error('Key required for press action');
          await page.keyboard.press(action.key);
          break;
        }

        case 'scroll': {
          const x = action.x ?? 0;
          const y = action.y ?? 500;
          await page.mouse.wheel(x, y);
          break;
        }

        case 'select': {
          if (!action.selector || !action.text) {
            throw new Error('Selector and text required for select action');
          }
          await page.selectOption(action.selector, action.text, { timeout });
          break;
        }

        case 'hover': {
          if (action.selector) {
            await page.hover(action.selector, { timeout });
          } else if (action.x !== undefined && action.y !== undefined) {
            await page.mouse.move(action.x, action.y);
          }
          break;
        }

        case 'wait': {
          if (action.selector) {
            await page.waitForSelector(action.selector, { timeout });
          } else {
            await page.waitForTimeout(action.timeout ?? 1000);
          }
          break;
        }

        case 'evaluate': {
          if (!action.script) throw new Error('Script required for evaluate action');
          const result = await page.evaluate(action.script);
          return { success: true, data: result };
        }
      }

      // Take screenshot after action
      const screenshot = await this.screenshot(browserId);
      return { success: true, screenshot };

    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }

  private async findByRef(page: Page, ref: string): Promise<ElementHandle | null> {
    // This is a simplified version - in production you'd maintain a ref map
    // For now, we'll use the accessibility tree to find elements
    const snapshot = await page.accessibility.snapshot({ interestingOnly: true });
    
    // Extract ref number
    const refNum = parseInt(ref.replace('e', ''), 10);
    
    // Find the element by traversing and counting
    let counter = 0;
    const findElement = async (node: any, locator: string): Promise<ElementHandle | null> => {
      if (counter === refNum) {
        // Try to find the element using role and name
        const role = node.role;
        const name = node.name;
        
        try {
          return await page.$(`[role="${role}"][aria-label="${name}"], ${role}:has-text("${name}")`);
        } catch {
          return null;
        }
      }
      counter++;
      
      if (node.children) {
        for (const child of node.children) {
          const found = await findElement(child, locator);
          if (found) return found;
        }
      }
      return null;
    };

    return snapshot ? findElement(snapshot, '') : null;
  }

  async injectRecorderScript(browserId: string): Promise<void> {
    const session = this.getSession(browserId);
    
    try {
      const script = await fs.readFile(this.recorderScriptPath, 'utf-8');
      await session.page.addScriptTag({ content: script });
    } catch (error) {
      console.error('Failed to inject recorder script:', error);
      throw error;
    }
  }

  async exposeRecorderCallback(browserId: string, callback: (event: any) => void): Promise<void> {
    const session = this.getSession(browserId);
    await session.page.exposeFunction('__workflowRecorderCallback', callback);
  }

  getPage(browserId: string): Page {
    return this.getSession(browserId).page;
  }

  private getSession(browserId: string): BrowserSession {
    const session = this.sessions.get(browserId);
    if (!session) {
      throw new Error(`Browser session ${browserId} not found`);
    }
    return session;
  }

  // Download handling
  async waitForDownload(browserId: string, action: () => Promise<void>): Promise<string> {
    const session = this.getSession(browserId);
    
    const [download] = await Promise.all([
      session.page.waitForEvent('download'),
      action(),
    ]);

    const downloadPath = path.join(app.getPath('downloads'), download.suggestedFilename());
    await download.saveAs(downloadPath);
    
    return downloadPath;
  }

  // File upload
  async uploadFile(browserId: string, selector: string, filePaths: string[]): Promise<void> {
    const session = this.getSession(browserId);
    const fileInput = await session.page.$(selector);
    if (fileInput) {
      await fileInput.setInputFiles(filePaths);
    }
  }

  // Get all cookies
  async getCookies(browserId: string): Promise<any[]> {
    const session = this.getSession(browserId);
    return session.context.cookies();
  }

  // Set cookies
  async setCookies(browserId: string, cookies: any[]): Promise<void> {
    const session = this.getSession(browserId);
    await session.context.addCookies(cookies);
  }

  // Save storage state (cookies + localStorage)
  async saveStorageState(browserId: string, path: string): Promise<void> {
    const session = this.getSession(browserId);
    await session.context.storageState({ path });
  }

  // Load storage state
  async loadStorageState(browserId: string, storagePath: string): Promise<void> {
    // Need to create new context with storage state
    const session = this.sessions.get(browserId);
    if (!session) return;

    const oldContext = session.context;
    const newContext = await session.browser.newContext({
      storageState: storagePath,
    });
    
    const newPage = await newContext.newPage();
    await oldContext.close();
    
    session.context = newContext;
    session.page = newPage;
  }
}
