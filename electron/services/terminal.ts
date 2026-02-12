import { EventEmitter } from 'events';
import { v4 as uuid } from 'uuid';
import { spawn, IPty } from 'node-pty';
import os from 'os';
import path from 'path';

interface TerminalOptions {
  cwd?: string;
  shell?: string;
  env?: Record<string, string>;
  cols?: number;
  rows?: number;
}

interface TerminalSession {
  id: string;
  pty: IPty;
  emitter: EventEmitter;
  createdAt: Date;
}

export class TerminalService {
  private sessions: Map<string, TerminalSession> = new Map();

  getDefaultShell(): string {
    if (process.platform === 'win32') {
      return process.env.COMSPEC || 'cmd.exe';
    }
    return process.env.SHELL || '/bin/bash';
  }

  create(options: TerminalOptions = {}): string {
    const id = uuid();
    const emitter = new EventEmitter();

    const shell = options.shell || this.getDefaultShell();
    const cwd = options.cwd || os.homedir();
    const env = { ...process.env, ...options.env } as Record<string, string>;

    // Determine shell args
    let shellArgs: string[] = [];
    if (process.platform === 'win32') {
      if (shell.includes('powershell')) {
        shellArgs = ['-NoLogo'];
      }
    } else {
      shellArgs = ['--login'];
    }

    const pty = spawn(shell, shellArgs, {
      name: 'xterm-256color',
      cols: options.cols || 80,
      rows: options.rows || 24,
      cwd,
      env,
      useConpty: process.platform === 'win32',
    });

    pty.onData((data) => {
      emitter.emit('data', data);
    });

    pty.onExit(({ exitCode }) => {
      emitter.emit('exit', exitCode);
      this.sessions.delete(id);
    });

    this.sessions.set(id, {
      id,
      pty,
      emitter,
      createdAt: new Date(),
    });

    return id;
  }

  write(terminalId: string, data: string): void {
    const session = this.sessions.get(terminalId);
    if (session) {
      session.pty.write(data);
    }
  }

  resize(terminalId: string, cols: number, rows: number): void {
    const session = this.sessions.get(terminalId);
    if (session) {
      session.pty.resize(cols, rows);
    }
  }

  close(terminalId: string): void {
    const session = this.sessions.get(terminalId);
    if (session) {
      session.pty.kill();
      this.sessions.delete(terminalId);
    }
  }

  closeAll(): void {
    for (const [id] of this.sessions) {
      this.close(id);
    }
  }

  on(terminalId: string, event: 'data' | 'exit', callback: (...args: any[]) => void): void {
    const session = this.sessions.get(terminalId);
    if (session) {
      session.emitter.on(event, callback);
    }
  }

  off(terminalId: string, event: 'data' | 'exit', callback: (...args: any[]) => void): void {
    const session = this.sessions.get(terminalId);
    if (session) {
      session.emitter.off(event, callback);
    }
  }

  // Execute a command and return the output
  async execute(command: string, options: TerminalOptions = {}): Promise<{ output: string; exitCode: number }> {
    return new Promise((resolve, reject) => {
      const id = this.create(options);
      const session = this.sessions.get(id);
      if (!session) {
        reject(new Error('Failed to create terminal session'));
        return;
      }

      let output = '';
      let commandSent = false;

      session.emitter.on('data', (data: string) => {
        output += data;
        
        // Send command after shell is ready (hacky but works)
        if (!commandSent && output.includes('$') || output.includes('>') || output.includes('#')) {
          commandSent = true;
          setTimeout(() => {
            session.pty.write(command + '\n');
            // Exit after command completes
            setTimeout(() => {
              session.pty.write('exit\n');
            }, 100);
          }, 100);
        }
      });

      session.emitter.on('exit', (exitCode: number) => {
        resolve({ output, exitCode });
      });

      // Timeout after 60 seconds
      setTimeout(() => {
        this.close(id);
        reject(new Error('Command execution timeout'));
      }, 60000);
    });
  }

  // Run a command in background (for workflow steps)
  async runCommand(
    command: string,
    options: TerminalOptions = {},
    onOutput?: (data: string) => void
  ): Promise<{ exitCode: number; output: string }> {
    return new Promise((resolve, reject) => {
      const shell = options.shell || this.getDefaultShell();
      const cwd = options.cwd || os.homedir();
      const env = { ...process.env, ...options.env } as Record<string, string>;

      let output = '';

      // Use shell to execute command directly
      const args = process.platform === 'win32' 
        ? ['/c', command]
        : ['-c', command];

      const pty = spawn(shell, args, {
        name: 'xterm-256color',
        cols: 120,
        rows: 30,
        cwd,
        env,
        useConpty: process.platform === 'win32',
      });

      pty.onData((data) => {
        output += data;
        onOutput?.(data);
      });

      pty.onExit(({ exitCode }) => {
        resolve({ exitCode, output });
      });

      // Timeout
      const timeout = setTimeout(() => {
        pty.kill();
        reject(new Error('Command timeout'));
      }, 300000); // 5 minutes

      pty.onExit(() => {
        clearTimeout(timeout);
      });
    });
  }

  // Get list of active sessions
  getActiveSessions(): Array<{ id: string; createdAt: Date }> {
    return Array.from(this.sessions.values()).map((s) => ({
      id: s.id,
      createdAt: s.createdAt,
    }));
  }
}
