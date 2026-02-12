import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Play,
  Save,
  ArrowLeft,
  Plus,
  Trash2,
  GripVertical,
  Globe,
  Terminal,
  FileText,
  Brain,
  Clock,
  GitBranch,
  ChevronDown,
  ChevronUp,
  Settings,
} from 'lucide-react';
import { toast } from '@/components/ui/toaster';
import { cn } from '@/lib/utils';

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

interface Workflow {
  id: string;
  name: string;
  description: string;
  steps: WorkflowStep[];
  variables: Record<string, any>;
  status: string;
}

const stepTypes = [
  { type: 'browser', label: 'Browser', icon: Globe, color: 'text-blue-500' },
  { type: 'terminal', label: 'Terminal', icon: Terminal, color: 'text-green-500' },
  { type: 'file', label: 'File', icon: FileText, color: 'text-yellow-500' },
  { type: 'ai', label: 'AI', icon: Brain, color: 'text-purple-500' },
  { type: 'wait', label: 'Wait', icon: Clock, color: 'text-gray-500' },
  { type: 'condition', label: 'Condition', icon: GitBranch, color: 'text-orange-500' },
];

const browserActions = [
  { action: 'launch', label: 'Launch Browser', params: ['url', 'headless'] },
  { action: 'navigate', label: 'Navigate', params: ['url'] },
  { action: 'click', label: 'Click', params: ['selector', 'ref'] },
  { action: 'type', label: 'Type Text', params: ['selector', 'text'] },
  { action: 'press', label: 'Press Key', params: ['key'] },
  { action: 'waitForElement', label: 'Wait for Element', params: ['selector'] },
  { action: 'screenshot', label: 'Screenshot', params: [] },
  { action: 'scroll', label: 'Scroll', params: ['x', 'y'] },
  { action: 'select', label: 'Select Option', params: ['selector', 'value'] },
  { action: 'download', label: 'Download File', params: ['clickSelector'] },
  { action: 'upload', label: 'Upload File', params: ['selector', 'files'] },
];

const terminalActions = [
  { action: 'execute', label: 'Execute Command', params: ['command', 'cwd'] },
];

const fileActions = [
  { action: 'read', label: 'Read File', params: ['path'] },
  { action: 'write', label: 'Write File', params: ['path', 'content'] },
  { action: 'move', label: 'Move File', params: ['from', 'to'] },
  { action: 'delete', label: 'Delete File', params: ['path'] },
  { action: 'mkdir', label: 'Create Directory', params: ['path'] },
  { action: 'list', label: 'List Directory', params: ['path'] },
];

const aiActions = [
  { action: 'analyze', label: 'Analyze', params: ['prompt'] },
  { action: 'decide', label: 'Make Decision', params: ['question'] },
  { action: 'extract', label: 'Extract Data', params: ['prompt', 'data'] },
];

const waitActions = [
  { action: 'delay', label: 'Delay', params: ['ms', 'seconds'] },
];

const conditionActions = [
  { action: 'if', label: 'If Condition', params: ['elementExists', 'variableEquals', 'expression'] },
];

function getActionsForType(type: string) {
  switch (type) {
    case 'browser': return browserActions;
    case 'terminal': return terminalActions;
    case 'file': return fileActions;
    case 'ai': return aiActions;
    case 'wait': return waitActions;
    case 'condition': return conditionActions;
    default: return [];
  }
}

export function WorkflowEditorPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [workflow, setWorkflow] = useState<Workflow | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [expandedSteps, setExpandedSteps] = useState<Set<string>>(new Set());
  const [runLogs, setRunLogs] = useState<any[]>([]);

  useEffect(() => {
    loadWorkflow();
  }, [id]);

  async function loadWorkflow() {
    if (!id) return;
    try {
      const data = await window.workflow.getWorkflow(id);
      if (data) {
        setWorkflow({
          ...data,
          steps: JSON.parse(data.steps || '[]'),
          variables: JSON.parse(data.variables || '{}'),
        });
      }
    } catch (error) {
      console.error('Failed to load workflow:', error);
      toast({ title: 'Error', description: 'Failed to load workflow', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }

  async function handleSave() {
    if (!workflow) return;
    setSaving(true);
    try {
      await window.workflow.updateWorkflow(workflow.id, {
        name: workflow.name,
        description: workflow.description,
        steps: workflow.steps,
        variables: workflow.variables,
      });
      toast({ title: 'Saved', description: 'Workflow saved successfully' });
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  }

  async function handleRun() {
    if (!workflow) return;
    setRunning(true);
    setRunLogs([]);

    // Listen for workflow events
    const unsubscribe = window.workflow.on('workflow:event', (event: any) => {
      setRunLogs((prev) => [...prev, event]);
    });

    try {
      await window.workflow.runWorkflow(workflow.id);
      toast({ title: 'Complete', description: 'Workflow completed successfully' });
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setRunning(false);
      unsubscribe();
    }
  }

  function addStep(type: string) {
    if (!workflow) return;
    const actions = getActionsForType(type);
    const defaultAction = actions[0];
    
    const newStep: WorkflowStep = {
      id: Math.random().toString(36).substring(7),
      type: type as any,
      action: defaultAction?.action || '',
      params: {},
      description: `New ${type} step`,
      timeout: 30000,
      retries: 0,
      continueOnError: false,
    };

    setWorkflow({
      ...workflow,
      steps: [...workflow.steps, newStep],
    });
    setExpandedSteps((prev) => new Set([...prev, newStep.id]));
  }

  function updateStep(stepId: string, updates: Partial<WorkflowStep>) {
    if (!workflow) return;
    setWorkflow({
      ...workflow,
      steps: workflow.steps.map((s) =>
        s.id === stepId ? { ...s, ...updates } : s
      ),
    });
  }

  function deleteStep(stepId: string) {
    if (!workflow) return;
    setWorkflow({
      ...workflow,
      steps: workflow.steps.filter((s) => s.id !== stepId),
    });
  }

  function moveStep(stepId: string, direction: 'up' | 'down') {
    if (!workflow) return;
    const index = workflow.steps.findIndex((s) => s.id === stepId);
    if (index === -1) return;
    
    const newIndex = direction === 'up' ? index - 1 : index + 1;
    if (newIndex < 0 || newIndex >= workflow.steps.length) return;

    const newSteps = [...workflow.steps];
    [newSteps[index], newSteps[newIndex]] = [newSteps[newIndex], newSteps[index]];
    
    setWorkflow({ ...workflow, steps: newSteps });
  }

  function toggleExpanded(stepId: string) {
    setExpandedSteps((prev) => {
      const next = new Set(prev);
      if (next.has(stepId)) {
        next.delete(stepId);
      } else {
        next.add(stepId);
      }
      return next;
    });
  }

  if (loading) {
    return <div className="flex items-center justify-center h-64">Loading...</div>;
  }

  if (!workflow) {
    return <div className="flex items-center justify-center h-64">Workflow not found</div>;
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => navigate('/workflows')}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div className="flex-1">
          <Input
            value={workflow.name}
            onChange={(e) => setWorkflow({ ...workflow, name: e.target.value })}
            className="text-2xl font-bold bg-transparent border-none px-0 focus-visible:ring-0"
          />
          <Input
            value={workflow.description}
            onChange={(e) => setWorkflow({ ...workflow, description: e.target.value })}
            placeholder="Add a description..."
            className="text-muted-foreground bg-transparent border-none px-0 focus-visible:ring-0"
          />
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={handleSave} disabled={saving}>
            <Save className="h-4 w-4 mr-2" />
            {saving ? 'Saving...' : 'Save'}
          </Button>
          <Button onClick={handleRun} disabled={running}>
            <Play className="h-4 w-4 mr-2" />
            {running ? 'Running...' : 'Run'}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Steps Editor */}
        <div className="lg:col-span-2 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Steps</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {workflow.steps.length === 0 ? (
                <p className="text-muted-foreground text-center py-8">
                  No steps yet. Add a step to get started.
                </p>
              ) : (
                workflow.steps.map((step, index) => {
                  const stepType = stepTypes.find((t) => t.type === step.type);
                  const Icon = stepType?.icon || Globe;
                  const isExpanded = expandedSteps.has(step.id);
                  const actions = getActionsForType(step.type);

                  return (
                    <Card key={step.id} className="border">
                      <div
                        className="flex items-center gap-3 p-3 cursor-pointer"
                        onClick={() => toggleExpanded(step.id)}
                      >
                        <GripVertical className="h-4 w-4 text-muted-foreground" />
                        <span className="text-sm text-muted-foreground w-6">{index + 1}</span>
                        <Icon className={cn('h-5 w-5', stepType?.color)} />
                        <span className="flex-1 font-medium">{step.description}</span>
                        <div className="flex gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={(e) => { e.stopPropagation(); moveStep(step.id, 'up'); }}
                            disabled={index === 0}
                          >
                            <ChevronUp className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={(e) => { e.stopPropagation(); moveStep(step.id, 'down'); }}
                            disabled={index === workflow.steps.length - 1}
                          >
                            <ChevronDown className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={(e) => { e.stopPropagation(); deleteStep(step.id); }}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="px-4 pb-4 pt-2 border-t space-y-4">
                          <div className="grid grid-cols-2 gap-4">
                            <div>
                              <label className="text-sm font-medium">Description</label>
                              <Input
                                value={step.description}
                                onChange={(e) => updateStep(step.id, { description: e.target.value })}
                              />
                            </div>
                            <div>
                              <label className="text-sm font-medium">Action</label>
                              <select
                                value={step.action}
                                onChange={(e) => updateStep(step.id, { action: e.target.value })}
                                className="w-full h-10 rounded-md border border-input bg-background px-3 py-2 text-sm"
                              >
                                {actions.map((a) => (
                                  <option key={a.action} value={a.action}>{a.label}</option>
                                ))}
                              </select>
                            </div>
                          </div>

                          {/* Dynamic params based on action */}
                          <div className="space-y-2">
                            <label className="text-sm font-medium">Parameters</label>
                            {actions.find((a) => a.action === step.action)?.params.map((param) => (
                              <div key={param} className="flex items-center gap-2">
                                <span className="text-sm text-muted-foreground w-24">{param}:</span>
                                <Input
                                  value={step.params[param] || ''}
                                  onChange={(e) =>
                                    updateStep(step.id, {
                                      params: { ...step.params, [param]: e.target.value },
                                    })
                                  }
                                  placeholder={`Enter ${param}...`}
                                />
                              </div>
                            ))}
                          </div>

                          <div className="grid grid-cols-3 gap-4">
                            <div>
                              <label className="text-sm font-medium">Timeout (ms)</label>
                              <Input
                                type="number"
                                value={step.timeout || 30000}
                                onChange={(e) => updateStep(step.id, { timeout: parseInt(e.target.value) })}
                              />
                            </div>
                            <div>
                              <label className="text-sm font-medium">Retries</label>
                              <Input
                                type="number"
                                value={step.retries || 0}
                                onChange={(e) => updateStep(step.id, { retries: parseInt(e.target.value) })}
                              />
                            </div>
                            <div className="flex items-end gap-2">
                              <input
                                type="checkbox"
                                id={`continue-${step.id}`}
                                checked={step.continueOnError}
                                onChange={(e) => updateStep(step.id, { continueOnError: e.target.checked })}
                                className="h-4 w-4"
                              />
                              <label htmlFor={`continue-${step.id}`} className="text-sm">
                                Continue on error
                              </label>
                            </div>
                          </div>
                        </div>
                      )}
                    </Card>
                  );
                })
              )}

              {/* Add Step Buttons */}
              <div className="flex flex-wrap gap-2 pt-4">
                {stepTypes.map((type) => {
                  const Icon = type.icon;
                  return (
                    <Button
                      key={type.type}
                      variant="outline"
                      size="sm"
                      onClick={() => addStep(type.type)}
                    >
                      <Icon className={cn('h-4 w-4 mr-1', type.color)} />
                      {type.label}
                    </Button>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Sidebar */}
        <div className="space-y-4">
          {/* Variables */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Variables</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground mb-2">
                Use {`{{variableName}}`} in step params
              </p>
              <div className="space-y-2">
                {Object.entries(workflow.variables).map(([key, value]) => (
                  <div key={key} className="flex gap-2">
                    <Input value={key} readOnly className="w-1/3" />
                    <Input
                      value={value as string}
                      onChange={(e) =>
                        setWorkflow({
                          ...workflow,
                          variables: { ...workflow.variables, [key]: e.target.value },
                        })
                      }
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => {
                        const { [key]: _, ...rest } = workflow.variables;
                        setWorkflow({ ...workflow, variables: rest });
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const name = `var${Object.keys(workflow.variables).length + 1}`;
                    setWorkflow({
                      ...workflow,
                      variables: { ...workflow.variables, [name]: '' },
                    });
                  }}
                >
                  <Plus className="h-4 w-4 mr-1" />
                  Add Variable
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Run Logs */}
          {runLogs.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Run Logs</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-1 max-h-64 overflow-auto text-xs font-mono">
                  {runLogs.map((log, i) => (
                    <div key={i} className="text-muted-foreground">
                      <span className="text-primary">[{log.type}]</span>{' '}
                      {log.data?.message || log.data?.description || log.error || JSON.stringify(log.data)}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
