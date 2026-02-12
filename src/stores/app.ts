import { create } from 'zustand';

interface Settings {
  theme: 'light' | 'dark' | 'system';
  defaultProvider: 'openai' | 'anthropic';
  defaultModel: string;
  autoSave: boolean;
  recordingQuality: 'low' | 'medium' | 'high';
  browserHeadless: boolean;
  terminalShell: string;
}

interface AppState {
  settings: Settings;
  hasOpenAIKey: boolean;
  hasAnthropicKey: boolean;
  isLoading: boolean;

  // Actions
  loadSettings: () => Promise<void>;
  updateSettings: (settings: Partial<Settings>) => Promise<void>;
  setApiKey: (provider: 'openai' | 'anthropic', key: string) => Promise<void>;
  checkApiKeys: () => Promise<void>;
}

const defaultSettings: Settings = {
  theme: 'dark',
  defaultProvider: 'anthropic',
  defaultModel: 'claude-sonnet-4-20250514',
  autoSave: true,
  recordingQuality: 'high',
  browserHeadless: false,
  terminalShell: '',
};

export const useAppStore = create<AppState>((set, get) => ({
  settings: defaultSettings,
  hasOpenAIKey: false,
  hasAnthropicKey: false,
  isLoading: true,

  loadSettings: async () => {
    try {
      const settings = await window.workflow.getSettings();
      set({ settings: { ...defaultSettings, ...settings }, isLoading: false });
      await get().checkApiKeys();
    } catch (error) {
      console.error('Failed to load settings:', error);
      set({ isLoading: false });
    }
  },

  updateSettings: async (newSettings) => {
    try {
      await window.workflow.saveSettings(newSettings);
      set((state) => ({
        settings: { ...state.settings, ...newSettings },
      }));
    } catch (error) {
      console.error('Failed to save settings:', error);
    }
  },

  setApiKey: async (provider, key) => {
    try {
      await window.workflow.setApiKey(provider, key);
      await get().checkApiKeys();
    } catch (error) {
      console.error('Failed to save API key:', error);
    }
  },

  checkApiKeys: async () => {
    try {
      const [openaiKey, anthropicKey] = await Promise.all([
        window.workflow.getApiKey('openai'),
        window.workflow.getApiKey('anthropic'),
      ]);
      set({
        hasOpenAIKey: !!openaiKey,
        hasAnthropicKey: !!anthropicKey,
      });
    } catch (error) {
      console.error('Failed to check API keys:', error);
    }
  },
}));
