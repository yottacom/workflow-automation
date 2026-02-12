import { EventEmitter } from 'events';
import { v4 as uuid } from 'uuid';
import { PlaywrightService } from './playwright';

interface RecordingOptions {
  captureKeystrokes: boolean;
  captureMouse: boolean;
  captureDom: boolean;
  captureNetwork: boolean;
  captureConsole: boolean;
}

interface RecordedEvent {
  timestamp: number;
  type: 'click' | 'input' | 'keypress' | 'navigation' | 'scroll' | 'select' | 'focus' | 'blur' | 'download' | 'upload';
  target: ElementSelector;
  data: any;
}

interface ElementSelector {
  xpath: string;
  css: string;
  text?: string;
  ariaLabel?: string;
  role?: string;
  id?: string;
  className?: string;
  tagName?: string;
  attributes: Record<string, string>;
}

interface DOMSnapshot {
  timestamp: number;
  url: string;
  title: string;
  html: string;
  accessibilityTree: any[];
}

interface RecordingResult {
  id: string;
  events: RecordedEvent[];
  duration: number;
  startUrl: string;
  snapshots: DOMSnapshot[];
  options: RecordingOptions;
}

interface RecordingSession {
  id: string;
  browserId: string;
  startTime: number;
  events: RecordedEvent[];
  snapshots: DOMSnapshot[];
  options: RecordingOptions;
  isPaused: boolean;
  startUrl: string;
}

const defaultOptions: RecordingOptions = {
  captureKeystrokes: true,
  captureMouse: true,
  captureDom: true,
  captureNetwork: true,
  captureConsole: true,
};

export class RecorderService {
  private sessions: Map<string, RecordingSession> = new Map();
  private emitters: Map<string, EventEmitter> = new Map();
  private playwrightService: PlaywrightService;

  constructor(playwrightService: PlaywrightService) {
    this.playwrightService = playwrightService;
  }

  async start(options?: Partial<RecordingOptions>): Promise<string> {
    const sessionId = uuid();
    const mergedOptions = { ...defaultOptions, ...options };

    // Launch browser
    const browserId = await this.playwrightService.launch({
      headless: false,
      url: 'about:blank',
    });

    const page = this.playwrightService.getPage(browserId);
    const emitter = new EventEmitter();
    this.emitters.set(sessionId, emitter);

    const session: RecordingSession = {
      id: sessionId,
      browserId,
      startTime: Date.now(),
      events: [],
      snapshots: [],
      options: mergedOptions,
      isPaused: false,
      startUrl: '',
    };

    this.sessions.set(sessionId, session);

    // Expose callback for recorder script
    await page.exposeFunction('__workflowRecorderCallback', (event: any) => {
      if (session.isPaused) return;
      
      const recordedEvent: RecordedEvent = {
        timestamp: Date.now() - session.startTime,
        type: event.type,
        target: event.target,
        data: event.data,
      };

      session.events.push(recordedEvent);
      emitter.emit('event', recordedEvent);

      // Take DOM snapshot on significant events
      if (['click', 'navigation', 'input'].includes(event.type) && mergedOptions.captureDom) {
        this.captureSnapshot(sessionId);
      }
    });

    // Inject recorder script on page load
    page.on('load', async () => {
      if (session.isPaused) return;
      
      await this.injectRecorder(sessionId);
      
      // Update start URL on first navigation
      if (!session.startUrl) {
        session.startUrl = page.url();
      }

      // Capture navigation event
      const event: RecordedEvent = {
        timestamp: Date.now() - session.startTime,
        type: 'navigation',
        target: {
          xpath: '',
          css: '',
          attributes: {},
        },
        data: {
          url: page.url(),
          title: await page.title(),
        },
      };
      session.events.push(event);
      emitter.emit('event', event);

      // Take initial snapshot
      if (mergedOptions.captureDom) {
        await this.captureSnapshot(sessionId);
      }
    });

    // Track downloads
    page.on('download', async (download) => {
      const event: RecordedEvent = {
        timestamp: Date.now() - session.startTime,
        type: 'download',
        target: {
          xpath: '',
          css: '',
          attributes: {},
        },
        data: {
          filename: download.suggestedFilename(),
          url: download.url(),
        },
      };
      session.events.push(event);
      emitter.emit('event', event);
    });

    // Track file uploads
    page.on('filechooser', async (fileChooser) => {
      const event: RecordedEvent = {
        timestamp: Date.now() - session.startTime,
        type: 'upload',
        target: {
          xpath: '',
          css: '',
          attributes: {},
        },
        data: {
          isMultiple: fileChooser.isMultiple(),
        },
      };
      session.events.push(event);
      emitter.emit('event', event);
    });

    // Track console messages
    if (mergedOptions.captureConsole) {
      page.on('console', (msg) => {
        emitter.emit('console', {
          type: msg.type(),
          text: msg.text(),
          location: msg.location(),
        });
      });
    }

    return sessionId;
  }

  async stop(sessionId: string): Promise<RecordingResult> {
    const session = this.sessions.get(sessionId);
    if (!session) {
      throw new Error(`Recording session ${sessionId} not found`);
    }

    // Take final snapshot
    await this.captureSnapshot(sessionId);

    // Close browser
    await this.playwrightService.close(session.browserId);

    // Build result
    const result: RecordingResult = {
      id: session.id,
      events: session.events,
      duration: Date.now() - session.startTime,
      startUrl: session.startUrl,
      snapshots: session.snapshots,
      options: session.options,
    };

    // Cleanup
    this.sessions.delete(sessionId);
    this.emitters.delete(sessionId);

    return result;
  }

  pause(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.isPaused = true;
    }
  }

  resume(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.isPaused = false;
    }
  }

  getStatus(sessionId: string): { isRecording: boolean; isPaused: boolean; duration: number; eventCount: number } {
    const session = this.sessions.get(sessionId);
    if (!session) {
      return { isRecording: false, isPaused: false, duration: 0, eventCount: 0 };
    }

    return {
      isRecording: true,
      isPaused: session.isPaused,
      duration: Date.now() - session.startTime,
      eventCount: session.events.length,
    };
  }

  on(sessionId: string, event: string, callback: (...args: any[]) => void): void {
    const emitter = this.emitters.get(sessionId);
    if (emitter) {
      emitter.on(event, callback);
    }
  }

  off(sessionId: string, event: string, callback: (...args: any[]) => void): void {
    const emitter = this.emitters.get(sessionId);
    if (emitter) {
      emitter.off(event, callback);
    }
  }

  private async injectRecorder(sessionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) return;

    const page = this.playwrightService.getPage(session.browserId);

    // Inject recorder script
    await page.evaluate(() => {
      // Prevent duplicate injection
      if ((window as any).__workflowRecorderInjected) return;
      (window as any).__workflowRecorderInjected = true;

      const getElementSelector = (element: Element): any => {
        const getXPath = (el: Element): string => {
          if (el.id) return `//*[@id="${el.id}"]`;
          
          const parts: string[] = [];
          let current: Element | null = el;
          
          while (current && current.nodeType === Node.ELEMENT_NODE) {
            let index = 1;
            let sibling = current.previousElementSibling;
            
            while (sibling) {
              if (sibling.tagName === current.tagName) index++;
              sibling = sibling.previousElementSibling;
            }
            
            const tagName = current.tagName.toLowerCase();
            const part = index > 1 ? `${tagName}[${index}]` : tagName;
            parts.unshift(part);
            current = current.parentElement;
          }
          
          return '/' + parts.join('/');
        };

        const getCssSelector = (el: Element): string => {
          if (el.id) return `#${el.id}`;
          
          const parts: string[] = [];
          let current: Element | null = el;
          
          while (current && current.nodeType === Node.ELEMENT_NODE) {
            let selector = current.tagName.toLowerCase();
            
            if (current.id) {
              selector = `#${current.id}`;
              parts.unshift(selector);
              break;
            }
            
            if (current.className && typeof current.className === 'string') {
              const classes = current.className.trim().split(/\s+/).filter(c => c);
              if (classes.length) {
                selector += '.' + classes.slice(0, 2).join('.');
              }
            }
            
            const parent = current.parentElement;
            if (parent) {
              const siblings = Array.from(parent.children).filter(c => c.tagName === current!.tagName);
              if (siblings.length > 1) {
                const index = siblings.indexOf(current) + 1;
                selector += `:nth-of-type(${index})`;
              }
            }
            
            parts.unshift(selector);
            current = current.parentElement;
          }
          
          return parts.join(' > ');
        };

        const attrs: Record<string, string> = {};
        for (const attr of Array.from(element.attributes)) {
          attrs[attr.name] = attr.value;
        }

        return {
          xpath: getXPath(element),
          css: getCssSelector(element),
          text: element.textContent?.trim().slice(0, 100),
          ariaLabel: element.getAttribute('aria-label'),
          role: element.getAttribute('role') || (element as HTMLElement).role,
          id: element.id,
          className: element.className,
          tagName: element.tagName.toLowerCase(),
          attributes: attrs,
        };
      };

      const sendEvent = (type: string, target: Element | null, data: any) => {
        (window as any).__workflowRecorderCallback({
          type,
          target: target ? getElementSelector(target) : { xpath: '', css: '', attributes: {} },
          data,
        });
      };

      // Click events
      document.addEventListener('click', (e) => {
        sendEvent('click', e.target as Element, {
          x: e.clientX,
          y: e.clientY,
          button: e.button,
        });
      }, true);

      // Input events (debounced)
      let inputTimeout: number;
      document.addEventListener('input', (e) => {
        const target = e.target as HTMLInputElement | HTMLTextAreaElement;
        clearTimeout(inputTimeout);
        inputTimeout = setTimeout(() => {
          sendEvent('input', target, {
            value: target.type === 'password' ? '***' : target.value,
            inputType: target.type,
          });
        }, 300) as any;
      }, true);

      // Select/change events
      document.addEventListener('change', (e) => {
        const target = e.target as HTMLSelectElement;
        if (target.tagName === 'SELECT') {
          sendEvent('select', target, {
            value: target.value,
            text: target.options[target.selectedIndex]?.text,
          });
        }
      }, true);

      // Keypress events (for special keys)
      document.addEventListener('keydown', (e) => {
        if (['Enter', 'Tab', 'Escape', 'Backspace', 'Delete'].includes(e.key) || e.ctrlKey || e.metaKey) {
          sendEvent('keypress', e.target as Element, {
            key: e.key,
            code: e.code,
            ctrlKey: e.ctrlKey,
            shiftKey: e.shiftKey,
            altKey: e.altKey,
            metaKey: e.metaKey,
          });
        }
      }, true);

      // Scroll events (throttled)
      let scrollTimeout: number;
      let lastScrollY = window.scrollY;
      window.addEventListener('scroll', () => {
        clearTimeout(scrollTimeout);
        scrollTimeout = setTimeout(() => {
          sendEvent('scroll', null, {
            x: window.scrollX,
            y: window.scrollY,
            deltaY: window.scrollY - lastScrollY,
          });
          lastScrollY = window.scrollY;
        }, 200) as any;
      }, true);

      // Focus events
      document.addEventListener('focus', (e) => {
        sendEvent('focus', e.target as Element, {});
      }, true);

      document.addEventListener('blur', (e) => {
        sendEvent('blur', e.target as Element, {});
      }, true);

      console.log('[Workflow Recorder] Injected successfully');
    });
  }

  private async captureSnapshot(sessionId: string): Promise<void> {
    const session = this.sessions.get(sessionId);
    if (!session) return;

    try {
      const snapshot = await this.playwrightService.getSnapshot(session.browserId);
      session.snapshots.push(snapshot);
    } catch (error) {
      console.error('Failed to capture snapshot:', error);
    }
  }
}
