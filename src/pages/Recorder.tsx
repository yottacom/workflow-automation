import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Play,
  Square,
  Pause,
  Circle,
  MousePointer,
  Keyboard,
  Globe,
  Clock,
  Sparkles,
  ChevronRight,
  CheckCircle,
  Loader2,
} from 'lucide-react';
import { toast } from '@/components/ui/toaster';
import { cn, formatDuration } from '@/lib/utils';

interface RecordedEvent {
  timestamp: number;
  type: string;
  target: {
    xpath: string;
    css: string;
    text?: string;
    tagName?: string;
  };
  data: any;
}

type RecordingState = 'idle' | 'recording' | 'paused' | 'processing' | 'complete';

export function RecorderPage() {
  const navigate = useNavigate();
  const [state, setState] = useState<RecordingState>('idle');
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [events, setEvents] = useState<RecordedEvent[]>([]);
  const [duration, setDuration] = useState(0);
  const [generatedWorkflow, setGeneratedWorkflow] = useState<any>(null);
  const [workflowName, setWorkflowName] = useState('');
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const eventsEndRef = useRef<HTMLDivElement>(null);

  // Options
  const [options, setOptions] = useState({
    captureKeystrokes: true,
    captureMouse: true,
    captureDom: true,
    captureNetwork: false,
    captureConsole: false,
  });

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    // Auto-scroll to latest event
    eventsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [events]);

  async function handleStart() {
    try {
      const id = await window.workflow.startRecording(options);
      setSessionId(id);
      setState('recording');
      setEvents([]);
      setDuration(0);
      setGeneratedWorkflow(null);

      // Start timer
      timerRef.current = setInterval(() => {
        setDuration((d) => d + 1000);
      }, 1000);

      // Listen for events
      const unsubscribe = window.workflow.on('recording:event', (sid: string, event: RecordedEvent) => {
        if (sid === id) {
          setEvents((prev) => [...prev, event]);
        }
      });

      // Store unsubscribe for cleanup
      (window as any).__recorderUnsubscribe = unsubscribe;

      toast({ title: 'Recording Started', description: 'Browser opened. Perform your actions.' });
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  }

  async function handleStop() {
    if (!sessionId) return;

    // Stop timer
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    // Unsubscribe from events
    if ((window as any).__recorderUnsubscribe) {
      (window as any).__recorderUnsubscribe();
    }

    setState('processing');

    try {
      const result = await window.workflow.stopRecording(sessionId);
      
      // Generate workflow from recording
      toast({ title: 'Analyzing', description: 'AI is generating workflow from recording...' });
      
      const workflow = await window.workflow.ai.generateWorkflow(result);
      setGeneratedWorkflow(workflow);
      setWorkflowName(workflow.name || 'Recorded Workflow');
      setState('complete');
      
      toast({ title: 'Complete', description: 'Workflow generated successfully!' });
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
      setState('idle');
    }

    setSessionId(null);
  }

  async function handlePause() {
    if (!sessionId) return;
    await window.workflow.pauseRecording(sessionId);
    setState('paused');
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }

  async function handleResume() {
    if (!sessionId) return;
    await window.workflow.resumeRecording(sessionId);
    setState('recording');
    timerRef.current = setInterval(() => {
      setDuration((d) => d + 1000);
    }, 1000);
  }

  async function handleSaveWorkflow() {
    if (!generatedWorkflow) return;

    try {
      const workflow = await window.workflow.createWorkflow({
        name: workflowName,
        description: generatedWorkflow.description,
        steps: generatedWorkflow.steps,
      });

      toast({ title: 'Saved', description: 'Workflow saved successfully!' });
      navigate(`/workflows/${workflow.id}`);
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  }

  function getEventIcon(type: string) {
    switch (type) {
      case 'click': return MousePointer;
      case 'input':
      case 'keypress': return Keyboard;
      case 'navigation': return Globe;
      default: return Circle;
    }
  }

  function getEventColor(type: string) {
    switch (type) {
      case 'click': return 'text-blue-500';
      case 'input':
      case 'keypress': return 'text-green-500';
      case 'navigation': return 'text-purple-500';
      case 'scroll': return 'text-yellow-500';
      default: return 'text-gray-500';
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Recorder</h1>
        <p className="text-muted-foreground">
          Record your browser actions to create automated workflows
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Panel */}
        <div className="lg:col-span-2 space-y-4">
          {/* Status Card */}
          <Card>
            <CardContent className="pt-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  {/* Status Indicator */}
                  <div className={cn(
                    'h-16 w-16 rounded-full flex items-center justify-center',
                    state === 'idle' && 'bg-muted',
                    state === 'recording' && 'bg-red-500/20 animate-pulse',
                    state === 'paused' && 'bg-yellow-500/20',
                    state === 'processing' && 'bg-blue-500/20',
                    state === 'complete' && 'bg-green-500/20'
                  )}>
                    {state === 'idle' && <Circle className="h-8 w-8 text-muted-foreground" />}
                    {state === 'recording' && <Circle className="h-8 w-8 text-red-500 fill-red-500" />}
                    {state === 'paused' && <Pause className="h-8 w-8 text-yellow-500" />}
                    {state === 'processing' && <Loader2 className="h-8 w-8 text-blue-500 animate-spin" />}
                    {state === 'complete' && <CheckCircle className="h-8 w-8 text-green-500" />}
                  </div>

                  <div>
                    <div className="text-2xl font-bold">
                      {state === 'idle' && 'Ready to Record'}
                      {state === 'recording' && 'Recording...'}
                      {state === 'paused' && 'Paused'}
                      {state === 'processing' && 'Processing...'}
                      {state === 'complete' && 'Recording Complete'}
                    </div>
                    <div className="text-muted-foreground flex items-center gap-4">
                      <span className="flex items-center gap-1">
                        <Clock className="h-4 w-4" />
                        {formatDuration(duration)}
                      </span>
                      <span>{events.length} events</span>
                    </div>
                  </div>
                </div>

                <div className="flex gap-2">
                  {state === 'idle' && (
                    <Button size="lg" onClick={handleStart}>
                      <Play className="h-5 w-5 mr-2" />
                      Start Recording
                    </Button>
                  )}
                  {state === 'recording' && (
                    <>
                      <Button variant="outline" size="lg" onClick={handlePause}>
                        <Pause className="h-5 w-5 mr-2" />
                        Pause
                      </Button>
                      <Button variant="destructive" size="lg" onClick={handleStop}>
                        <Square className="h-5 w-5 mr-2" />
                        Stop
                      </Button>
                    </>
                  )}
                  {state === 'paused' && (
                    <>
                      <Button variant="outline" size="lg" onClick={handleResume}>
                        <Play className="h-5 w-5 mr-2" />
                        Resume
                      </Button>
                      <Button variant="destructive" size="lg" onClick={handleStop}>
                        <Square className="h-5 w-5 mr-2" />
                        Stop
                      </Button>
                    </>
                  )}
                  {state === 'complete' && (
                    <Button size="lg" onClick={() => { setState('idle'); setEvents([]); setDuration(0); }}>
                      <Play className="h-5 w-5 mr-2" />
                      New Recording
                    </Button>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Events Log */}
          {(state !== 'idle' || events.length > 0) && (
            <Card>
              <CardHeader>
                <CardTitle>Recorded Events</CardTitle>
                <CardDescription>Actions captured during recording</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="max-h-80 overflow-auto space-y-2">
                  {events.length === 0 ? (
                    <p className="text-muted-foreground text-center py-8">
                      Waiting for events...
                    </p>
                  ) : (
                    events.map((event, index) => {
                      const Icon = getEventIcon(event.type);
                      const color = getEventColor(event.type);

                      return (
                        <div
                          key={index}
                          className="flex items-start gap-3 p-2 rounded-md hover:bg-muted/50"
                        >
                          <Icon className={cn('h-4 w-4 mt-0.5', color)} />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-medium capitalize">{event.type}</span>
                              <span className="text-xs text-muted-foreground">
                                {formatDuration(event.timestamp)}
                              </span>
                            </div>
                            <div className="text-sm text-muted-foreground truncate">
                              {event.target.text || event.target.tagName || event.target.css}
                            </div>
                            {event.data?.value && (
                              <div className="text-xs text-muted-foreground mt-1">
                                Value: {event.data.value}
                              </div>
                            )}
                            {event.data?.url && (
                              <div className="text-xs text-muted-foreground mt-1 truncate">
                                URL: {event.data.url}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={eventsEndRef} />
                </div>
              </CardContent>
            </Card>
          )}

          {/* Generated Workflow */}
          {state === 'complete' && generatedWorkflow && (
            <Card className="border-green-500/50">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-green-500" />
                  Generated Workflow
                </CardTitle>
                <CardDescription>{generatedWorkflow.description}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <label className="text-sm font-medium">Workflow Name</label>
                  <Input
                    value={workflowName}
                    onChange={(e) => setWorkflowName(e.target.value)}
                    placeholder="Enter workflow name..."
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">Steps ({generatedWorkflow.steps?.length || 0})</label>
                  <div className="space-y-1 max-h-48 overflow-auto">
                    {generatedWorkflow.steps?.map((step: any, index: number) => (
                      <div key={index} className="flex items-center gap-2 text-sm p-2 bg-muted rounded">
                        <span className="text-muted-foreground">{index + 1}.</span>
                        <span className="font-medium">[{step.type}]</span>
                        <span>{step.description}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="flex gap-2">
                  <Button onClick={handleSaveWorkflow} className="flex-1">
                    Save Workflow
                    <ChevronRight className="h-4 w-4 ml-2" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Options Sidebar */}
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Recording Options</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {[
                { key: 'captureKeystrokes', label: 'Capture Keystrokes', icon: Keyboard },
                { key: 'captureMouse', label: 'Capture Mouse Events', icon: MousePointer },
                { key: 'captureDom', label: 'Capture DOM Snapshots', icon: Globe },
              ].map((opt) => {
                const Icon = opt.icon;
                return (
                  <label key={opt.key} className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={options[opt.key as keyof typeof options]}
                      onChange={(e) =>
                        setOptions({ ...options, [opt.key]: e.target.checked })
                      }
                      disabled={state !== 'idle'}
                      className="h-4 w-4"
                    />
                    <Icon className="h-4 w-4 text-muted-foreground" />
                    <span className="text-sm">{opt.label}</span>
                  </label>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Tips</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground space-y-2">
              <p>• A browser window will open when you start recording</p>
              <p>• Navigate to your target website and perform your actions</p>
              <p>• Click, type, and interact naturally</p>
              <p>• The AI will analyze your actions and create a reusable workflow</p>
              <p>• You can edit the generated workflow before saving</p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
