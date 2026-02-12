import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAppStore } from '@/stores/app';
import { toast } from '@/components/ui/toaster';
import {
  Key,
  Eye,
  EyeOff,
  CheckCircle,
  XCircle,
  Save,
  Trash2,
  Moon,
  Sun,
  Monitor,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export function SettingsPage() {
  const { settings, updateSettings, hasOpenAIKey, hasAnthropicKey, setApiKey, checkApiKeys } = useAppStore();
  
  const [openaiKey, setOpenaiKey] = useState('');
  const [anthropicKey, setAnthropicKey] = useState('');
  const [showOpenAI, setShowOpenAI] = useState(false);
  const [showAnthropic, setShowAnthropic] = useState(false);
  const [saving, setSaving] = useState(false);

  async function handleSaveOpenAI() {
    if (!openaiKey.trim()) return;
    setSaving(true);
    try {
      await setApiKey('openai', openaiKey.trim());
      setOpenaiKey('');
      toast({ title: 'Saved', description: 'OpenAI API key saved successfully' });
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveAnthropic() {
    if (!anthropicKey.trim()) return;
    setSaving(true);
    try {
      await setApiKey('anthropic', anthropicKey.trim());
      setAnthropicKey('');
      toast({ title: 'Saved', description: 'Anthropic API key saved successfully' });
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteKey(provider: 'openai' | 'anthropic') {
    if (!confirm(`Are you sure you want to delete the ${provider} API key?`)) return;
    try {
      await window.workflow.deleteApiKey(provider);
      await checkApiKeys();
      toast({ title: 'Deleted', description: `${provider} API key deleted` });
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  }

  async function handleUpdateSetting<K extends keyof typeof settings>(
    key: K,
    value: typeof settings[K]
  ) {
    await updateSettings({ [key]: value });
    toast({ title: 'Saved', description: 'Setting updated' });
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-3xl font-bold">Settings</h1>
        <p className="text-muted-foreground">Configure your automation preferences</p>
      </div>

      {/* API Keys */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Key className="h-5 w-5" />
            API Keys
          </CardTitle>
          <CardDescription>
            Configure your AI provider API keys. Keys are stored securely using your system's keychain.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* OpenAI */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-medium">OpenAI</span>
                {hasOpenAIKey ? (
                  <span className="flex items-center gap-1 text-sm text-green-500">
                    <CheckCircle className="h-4 w-4" />
                    Configured
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-sm text-muted-foreground">
                    <XCircle className="h-4 w-4" />
                    Not configured
                  </span>
                )}
              </div>
              {hasOpenAIKey && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleDeleteKey('openai')}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              )}
            </div>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Input
                  type={showOpenAI ? 'text' : 'password'}
                  value={openaiKey}
                  onChange={(e) => setOpenaiKey(e.target.value)}
                  placeholder={hasOpenAIKey ? '••••••••••••••••' : 'sk-...'}
                />
                <button
                  type="button"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  onClick={() => setShowOpenAI(!showOpenAI)}
                >
                  {showOpenAI ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <Button onClick={handleSaveOpenAI} disabled={!openaiKey.trim() || saving}>
                <Save className="h-4 w-4 mr-2" />
                Save
              </Button>
            </div>
          </div>

          {/* Anthropic */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="font-medium">Anthropic</span>
                {hasAnthropicKey ? (
                  <span className="flex items-center gap-1 text-sm text-green-500">
                    <CheckCircle className="h-4 w-4" />
                    Configured
                  </span>
                ) : (
                  <span className="flex items-center gap-1 text-sm text-muted-foreground">
                    <XCircle className="h-4 w-4" />
                    Not configured
                  </span>
                )}
              </div>
              {hasAnthropicKey && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleDeleteKey('anthropic')}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              )}
            </div>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Input
                  type={showAnthropic ? 'text' : 'password'}
                  value={anthropicKey}
                  onChange={(e) => setAnthropicKey(e.target.value)}
                  placeholder={hasAnthropicKey ? '••••••••••••••••' : 'sk-ant-...'}
                />
                <button
                  type="button"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  onClick={() => setShowAnthropic(!showAnthropic)}
                >
                  {showAnthropic ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <Button onClick={handleSaveAnthropic} disabled={!anthropicKey.trim() || saving}>
                <Save className="h-4 w-4 mr-2" />
                Save
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* AI Preferences */}
      <Card>
        <CardHeader>
          <CardTitle>AI Preferences</CardTitle>
          <CardDescription>Configure default AI provider and model</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="text-sm font-medium">Default Provider</label>
            <select
              value={settings.defaultProvider}
              onChange={(e) => handleUpdateSetting('defaultProvider', e.target.value as any)}
              className="w-full h-10 rounded-md border border-input bg-background px-3 py-2 text-sm mt-1"
            >
              <option value="anthropic">Anthropic (Claude)</option>
              <option value="openai">OpenAI (GPT)</option>
            </select>
          </div>
          <div>
            <label className="text-sm font-medium">Default Model</label>
            <select
              value={settings.defaultModel}
              onChange={(e) => handleUpdateSetting('defaultModel', e.target.value)}
              className="w-full h-10 rounded-md border border-input bg-background px-3 py-2 text-sm mt-1"
            >
              {settings.defaultProvider === 'anthropic' ? (
                <>
                  <option value="claude-sonnet-4-20250514">Claude Sonnet 4</option>
                  <option value="claude-3-5-sonnet-20241022">Claude 3.5 Sonnet</option>
                  <option value="claude-3-opus-20240229">Claude 3 Opus</option>
                  <option value="claude-3-haiku-20240307">Claude 3 Haiku</option>
                </>
              ) : (
                <>
                  <option value="gpt-4o">GPT-4o</option>
                  <option value="gpt-4o-mini">GPT-4o Mini</option>
                  <option value="gpt-4-turbo">GPT-4 Turbo</option>
                </>
              )}
            </select>
          </div>
        </CardContent>
      </Card>

      {/* Appearance */}
      <Card>
        <CardHeader>
          <CardTitle>Appearance</CardTitle>
          <CardDescription>Customize the look and feel</CardDescription>
        </CardHeader>
        <CardContent>
          <div>
            <label className="text-sm font-medium mb-3 block">Theme</label>
            <div className="flex gap-2">
              {[
                { value: 'light', icon: Sun, label: 'Light' },
                { value: 'dark', icon: Moon, label: 'Dark' },
                { value: 'system', icon: Monitor, label: 'System' },
              ].map((theme) => {
                const Icon = theme.icon;
                return (
                  <Button
                    key={theme.value}
                    variant={settings.theme === theme.value ? 'default' : 'outline'}
                    onClick={() => handleUpdateSetting('theme', theme.value as any)}
                    className="flex-1"
                  >
                    <Icon className="h-4 w-4 mr-2" />
                    {theme.label}
                  </Button>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Browser Settings */}
      <Card>
        <CardHeader>
          <CardTitle>Browser Automation</CardTitle>
          <CardDescription>Configure browser behavior during automation</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <label className="flex items-center justify-between cursor-pointer">
            <div>
              <div className="font-medium">Headless Mode</div>
              <div className="text-sm text-muted-foreground">
                Run browser without visible window (faster but harder to debug)
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.browserHeadless}
              onChange={(e) => handleUpdateSetting('browserHeadless', e.target.checked)}
              className="h-5 w-5"
            />
          </label>
        </CardContent>
      </Card>

      {/* Terminal Settings */}
      <Card>
        <CardHeader>
          <CardTitle>Terminal</CardTitle>
          <CardDescription>Configure terminal behavior</CardDescription>
        </CardHeader>
        <CardContent>
          <div>
            <label className="text-sm font-medium">Default Shell</label>
            <Input
              value={settings.terminalShell}
              onChange={(e) => handleUpdateSetting('terminalShell', e.target.value)}
              placeholder={window.workflow.app.getPlatform() === 'win32' ? 'powershell.exe' : '/bin/zsh'}
              className="mt-1"
            />
            <p className="text-xs text-muted-foreground mt-1">
              Leave empty to use system default
            </p>
          </div>
        </CardContent>
      </Card>

      {/* About */}
      <Card>
        <CardHeader>
          <CardTitle>About</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <p>Workflow Automation v1.0.0</p>
          <p>Built with Electron, React, and Playwright</p>
          <p>Platform: {window.workflow.app.getPlatform()}</p>
        </CardContent>
      </Card>
    </div>
  );
}
