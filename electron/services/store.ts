import Store from 'electron-store';
import { safeStorage } from 'electron';

interface Settings {
  theme: 'light' | 'dark' | 'system';
  defaultProvider: 'openai' | 'anthropic';
  defaultModel: string;
  autoSave: boolean;
  recordingQuality: 'low' | 'medium' | 'high';
  browserHeadless: boolean;
  terminalShell: string;
}

interface StoreSchema {
  settings: Settings;
  encryptedKeys: {
    openai?: string;
    anthropic?: string;
  };
}

const defaultSettings: Settings = {
  theme: 'system',
  defaultProvider: 'anthropic',
  defaultModel: 'claude-sonnet-4-20250514',
  autoSave: true,
  recordingQuality: 'high',
  browserHeadless: false,
  terminalShell: process.platform === 'win32' ? 'powershell.exe' : '/bin/zsh',
};

export class SecureStore {
  private store: Store<StoreSchema>;

  constructor() {
    this.store = new Store<StoreSchema>({
      name: 'workflow-automation',
      defaults: {
        settings: defaultSettings,
        encryptedKeys: {},
      },
      encryptionKey: 'workflow-automation-2024', // Additional layer, main encryption via safeStorage
    });
  }

  // Settings
  getSettings(): Settings {
    return this.store.get('settings');
  }

  saveSettings(settings: Partial<Settings>): void {
    const current = this.getSettings();
    this.store.set('settings', { ...current, ...settings });
  }

  // API Keys (encrypted with OS keychain)
  getApiKey(provider: 'openai' | 'anthropic'): string | null {
    const encryptedKeys = this.store.get('encryptedKeys');
    const encrypted = encryptedKeys[provider];
    
    if (!encrypted) return null;
    
    try {
      if (safeStorage.isEncryptionAvailable()) {
        const buffer = Buffer.from(encrypted, 'base64');
        return safeStorage.decryptString(buffer);
      }
      // Fallback for systems without keychain
      return Buffer.from(encrypted, 'base64').toString('utf-8');
    } catch (error) {
      console.error(`Failed to decrypt ${provider} API key:`, error);
      return null;
    }
  }

  setApiKey(provider: 'openai' | 'anthropic', key: string): void {
    let encrypted: string;
    
    if (safeStorage.isEncryptionAvailable()) {
      const buffer = safeStorage.encryptString(key);
      encrypted = buffer.toString('base64');
    } else {
      // Fallback
      encrypted = Buffer.from(key).toString('base64');
    }
    
    const encryptedKeys = this.store.get('encryptedKeys');
    encryptedKeys[provider] = encrypted;
    this.store.set('encryptedKeys', encryptedKeys);
  }

  deleteApiKey(provider: 'openai' | 'anthropic'): void {
    const encryptedKeys = this.store.get('encryptedKeys');
    delete encryptedKeys[provider];
    this.store.set('encryptedKeys', encryptedKeys);
  }

  hasApiKey(provider: 'openai' | 'anthropic'): boolean {
    return this.getApiKey(provider) !== null;
  }

  // Generic store access
  get<K extends keyof StoreSchema>(key: K): StoreSchema[K] {
    return this.store.get(key);
  }

  set<K extends keyof StoreSchema>(key: K, value: StoreSchema[K]): void {
    this.store.set(key, value);
  }

  // Clear all data
  clear(): void {
    this.store.clear();
  }
}

export const secureStore = new SecureStore();
