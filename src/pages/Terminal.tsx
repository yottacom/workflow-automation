import { useEffect, useRef, useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Plus, X, Maximize2, Minimize2 } from 'lucide-react';
import { Terminal as XTerm } from 'xterm';
import { FitAddon } from 'xterm-addon-fit';
import 'xterm/css/xterm.css';
import { cn } from '@/lib/utils';

interface TerminalTab {
  id: string;
  title: string;
}

export function TerminalPage() {
  const [tabs, setTabs] = useState<TerminalTab[]>([]);
  const [activeTab, setActiveTab] = useState<string | null>(null);
  const [isMaximized, setIsMaximized] = useState(false);
  const terminalsRef = useRef<Map<string, { term: XTerm; fit: FitAddon }>>(new Map());
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Create initial terminal
    createTerminal();

    return () => {
      // Cleanup all terminals
      terminalsRef.current.forEach(({ term }, id) => {
        term.dispose();
        window.workflow.terminal.close(id).catch(() => {});
      });
    };
  }, []);

  useEffect(() => {
    // Handle resize
    const handleResize = () => {
      if (activeTab) {
        const terminal = terminalsRef.current.get(activeTab);
        if (terminal) {
          terminal.fit.fit();
          const { cols, rows } = terminal.term;
          window.workflow.terminal.resize(activeTab, cols, rows).catch(() => {});
        }
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [activeTab]);

  async function createTerminal() {
    try {
      const id = await window.workflow.terminal.create();
      
      const term = new XTerm({
        theme: {
          background: '#0a0a0a',
          foreground: '#e5e5e5',
          cursor: '#e5e5e5',
          cursorAccent: '#0a0a0a',
          black: '#0a0a0a',
          red: '#f87171',
          green: '#4ade80',
          yellow: '#facc15',
          blue: '#60a5fa',
          magenta: '#c084fc',
          cyan: '#22d3ee',
          white: '#e5e5e5',
          brightBlack: '#525252',
          brightRed: '#fca5a5',
          brightGreen: '#86efac',
          brightYellow: '#fde047',
          brightBlue: '#93c5fd',
          brightMagenta: '#d8b4fe',
          brightCyan: '#67e8f9',
          brightWhite: '#ffffff',
        },
        fontFamily: 'JetBrains Mono, Menlo, Monaco, Consolas, monospace',
        fontSize: 14,
        cursorBlink: true,
        allowTransparency: true,
      });

      const fit = new FitAddon();
      term.loadAddon(fit);

      terminalsRef.current.set(id, { term, fit });

      const newTab: TerminalTab = {
        id,
        title: `Terminal ${tabs.length + 1}`,
      };

      setTabs((prev) => [...prev, newTab]);
      setActiveTab(id);

      // Handle terminal data
      term.onData((data) => {
        window.workflow.terminal.write(id, data);
      });

      // Listen for output
      const unsubscribeData = window.workflow.terminal.onData((terminalId, data) => {
        if (terminalId === id) {
          term.write(data);
        }
      });

      const unsubscribeExit = window.workflow.terminal.onExit((terminalId, code) => {
        if (terminalId === id) {
          term.write(`\r\n[Process exited with code ${code}]\r\n`);
        }
      });

      // Store cleanup functions
      (term as any).__cleanup = () => {
        unsubscribeData();
        unsubscribeExit();
      };

      // Mount terminal after state update
      setTimeout(() => {
        const container = document.getElementById(`terminal-${id}`);
        if (container) {
          term.open(container);
          fit.fit();
          term.focus();
          
          const { cols, rows } = term;
          window.workflow.terminal.resize(id, cols, rows);
        }
      }, 0);

    } catch (error) {
      console.error('Failed to create terminal:', error);
    }
  }

  function closeTerminal(id: string) {
    const terminal = terminalsRef.current.get(id);
    if (terminal) {
      (terminal.term as any).__cleanup?.();
      terminal.term.dispose();
      window.workflow.terminal.close(id).catch(() => {});
      terminalsRef.current.delete(id);
    }

    setTabs((prev) => prev.filter((t) => t.id !== id));
    
    if (activeTab === id) {
      const remaining = tabs.filter((t) => t.id !== id);
      setActiveTab(remaining.length > 0 ? remaining[remaining.length - 1].id : null);
    }
  }

  function switchTab(id: string) {
    setActiveTab(id);
    
    setTimeout(() => {
      const terminal = terminalsRef.current.get(id);
      if (terminal) {
        terminal.fit.fit();
        terminal.term.focus();
      }
    }, 0);
  }

  return (
    <div className={cn(
      'space-y-4',
      isMaximized && 'fixed inset-0 z-50 bg-background p-4'
    )}>
      {!isMaximized && (
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">Terminal</h1>
            <p className="text-muted-foreground">Run commands and scripts</p>
          </div>
        </div>
      )}

      <Card className={cn(
        'overflow-hidden',
        isMaximized ? 'h-full' : 'h-[600px]'
      )}>
        {/* Tabs */}
        <div className="flex items-center bg-card border-b px-2">
          <div className="flex-1 flex items-center gap-1 overflow-x-auto py-2">
            {tabs.map((tab) => (
              <div
                key={tab.id}
                className={cn(
                  'flex items-center gap-2 px-3 py-1.5 rounded-md text-sm cursor-pointer transition-colors',
                  activeTab === tab.id
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:bg-muted'
                )}
                onClick={() => switchTab(tab.id)}
              >
                <span>{tab.title}</span>
                <button
                  className="hover:bg-white/20 rounded p-0.5"
                  onClick={(e) => {
                    e.stopPropagation();
                    closeTerminal(tab.id);
                  }}
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
            <Button
              variant="ghost"
              size="sm"
              className="h-8 px-2"
              onClick={createTerminal}
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => setIsMaximized(!isMaximized)}
          >
            {isMaximized ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </Button>
        </div>

        {/* Terminal Content */}
        <CardContent 
          ref={containerRef}
          className={cn(
            'p-0 bg-[#0a0a0a]',
            isMaximized ? 'h-[calc(100%-48px)]' : 'h-[calc(600px-48px)]'
          )}
        >
          {tabs.map((tab) => (
            <div
              key={tab.id}
              id={`terminal-${tab.id}`}
              className={cn(
                'h-full w-full',
                activeTab !== tab.id && 'hidden'
              )}
            />
          ))}
          {tabs.length === 0 && (
            <div className="flex items-center justify-center h-full text-muted-foreground">
              <div className="text-center">
                <p className="mb-4">No terminals open</p>
                <Button onClick={createTerminal}>
                  <Plus className="h-4 w-4 mr-2" />
                  New Terminal
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
