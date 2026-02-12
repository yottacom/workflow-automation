import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Plus,
  Trash2,
  Play,
  Pause,
  Calendar,
  Clock,
  CheckCircle,
  AlertCircle,
  Edit,
} from 'lucide-react';
import { toast } from '@/components/ui/toaster';
import { formatDate } from '@/lib/utils';

interface Schedule {
  id: string;
  workflowId: string;
  name: string;
  cronExpression: string;
  timezone: string;
  enabled: boolean;
  lastRunAt?: string;
  nextRunAt?: string;
  createdAt: string;
  workflow?: {
    id: string;
    name: string;
  };
}

interface Workflow {
  id: string;
  name: string;
}

const cronPresets = [
  { label: 'Every minute', cron: '* * * * *' },
  { label: 'Every 5 minutes', cron: '*/5 * * * *' },
  { label: 'Every hour', cron: '0 * * * *' },
  { label: 'Every day at midnight', cron: '0 0 * * *' },
  { label: 'Every day at 9 AM', cron: '0 9 * * *' },
  { label: 'Every Monday at 9 AM', cron: '0 9 * * 1' },
  { label: 'Every weekday at 9 AM', cron: '0 9 * * 1-5' },
  { label: 'Every month on the 1st', cron: '0 0 1 * *' },
];

export function SchedulerPage() {
  const [searchParams] = useSearchParams();
  const preselectedWorkflowId = searchParams.get('workflowId');

  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  // Form state
  const [formData, setFormData] = useState({
    workflowId: preselectedWorkflowId || '',
    name: '',
    cronExpression: '0 9 * * *',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (preselectedWorkflowId) {
      setFormData((prev) => ({ ...prev, workflowId: preselectedWorkflowId }));
      setShowForm(true);
    }
  }, [preselectedWorkflowId]);

  async function loadData() {
    try {
      const [schedulesData, workflowsData] = await Promise.all([
        window.workflow.scheduler.getSchedules(),
        window.workflow.getWorkflows(),
      ]);
      setSchedules(schedulesData);
      setWorkflows(workflowsData);
    } catch (error) {
      console.error('Failed to load data:', error);
      toast({ title: 'Error', description: 'Failed to load schedules', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    if (!formData.workflowId) {
      toast({ title: 'Error', description: 'Please select a workflow', variant: 'destructive' });
      return;
    }

    try {
      if (editingId) {
        await window.workflow.scheduler.updateSchedule(editingId, {
          name: formData.name,
          cronExpression: formData.cronExpression,
          timezone: formData.timezone,
        });
        toast({ title: 'Updated', description: 'Schedule updated successfully' });
      } else {
        await window.workflow.scheduler.createSchedule(formData);
        toast({ title: 'Created', description: 'Schedule created successfully' });
      }

      setShowForm(false);
      setEditingId(null);
      setFormData({
        workflowId: '',
        name: '',
        cronExpression: '0 9 * * *',
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
      loadData();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  }

  async function handleToggle(id: string, enabled: boolean) {
    try {
      if (enabled) {
        await window.workflow.scheduler.disableSchedule(id);
      } else {
        await window.workflow.scheduler.enableSchedule(id);
      }
      loadData();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('Are you sure you want to delete this schedule?')) return;

    try {
      await window.workflow.scheduler.deleteSchedule(id);
      toast({ title: 'Deleted', description: 'Schedule deleted successfully' });
      loadData();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  }

  async function handleRunNow(id: string) {
    try {
      await window.workflow.scheduler.runNow(id);
      toast({ title: 'Triggered', description: 'Workflow triggered successfully' });
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  }

  function handleEdit(schedule: Schedule) {
    setFormData({
      workflowId: schedule.workflowId,
      name: schedule.name,
      cronExpression: schedule.cronExpression,
      timezone: schedule.timezone,
    });
    setEditingId(schedule.id);
    setShowForm(true);
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Scheduler</h1>
          <p className="text-muted-foreground">Schedule workflows to run automatically</p>
        </div>
        <Button onClick={() => setShowForm(true)}>
          <Plus className="h-4 w-4 mr-2" />
          New Schedule
        </Button>
      </div>

      {/* Create/Edit Form */}
      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle>{editingId ? 'Edit Schedule' : 'Create Schedule'}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium">Workflow</label>
                  <select
                    value={formData.workflowId}
                    onChange={(e) => setFormData({ ...formData, workflowId: e.target.value })}
                    className="w-full h-10 rounded-md border border-input bg-background px-3 py-2 text-sm"
                    disabled={!!editingId}
                  >
                    <option value="">Select a workflow...</option>
                    {workflows.map((w) => (
                      <option key={w.id} value={w.id}>{w.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-sm font-medium">Schedule Name</label>
                  <Input
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g., Daily Morning Run"
                  />
                </div>
              </div>

              <div>
                <label className="text-sm font-medium">Cron Expression</label>
                <Input
                  value={formData.cronExpression}
                  onChange={(e) => setFormData({ ...formData, cronExpression: e.target.value })}
                  placeholder="* * * * *"
                />
                <div className="flex flex-wrap gap-2 mt-2">
                  {cronPresets.map((preset) => (
                    <Button
                      key={preset.cron}
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setFormData({ ...formData, cronExpression: preset.cron })}
                    >
                      {preset.label}
                    </Button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-sm font-medium">Timezone</label>
                <Input
                  value={formData.timezone}
                  onChange={(e) => setFormData({ ...formData, timezone: e.target.value })}
                />
              </div>

              <div className="flex gap-2">
                <Button type="submit">
                  {editingId ? 'Update' : 'Create'} Schedule
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setShowForm(false);
                    setEditingId(null);
                  }}
                >
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Schedules List */}
      {loading ? (
        <div className="text-center text-muted-foreground py-12">Loading...</div>
      ) : schedules.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Calendar className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <p className="text-muted-foreground mb-4">No schedules yet</p>
            <Button onClick={() => setShowForm(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Create your first schedule
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {schedules.map((schedule) => (
            <Card key={schedule.id}>
              <CardContent className="py-4">
                <div className="flex items-center gap-4">
                  {/* Status */}
                  <div className={`h-10 w-10 rounded-full flex items-center justify-center ${
                    schedule.enabled ? 'bg-green-500/20' : 'bg-muted'
                  }`}>
                    {schedule.enabled ? (
                      <CheckCircle className="h-5 w-5 text-green-500" />
                    ) : (
                      <Pause className="h-5 w-5 text-muted-foreground" />
                    )}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="font-medium">{schedule.name || 'Unnamed Schedule'}</div>
                    <div className="text-sm text-muted-foreground">
                      {schedule.workflow?.name || 'Unknown Workflow'}
                    </div>
                  </div>

                  {/* Schedule Info */}
                  <div className="text-right text-sm">
                    <div className="font-mono text-muted-foreground">{schedule.cronExpression}</div>
                    {schedule.nextRunAt && (
                      <div className="flex items-center gap-1 text-muted-foreground">
                        <Clock className="h-3 w-3" />
                        Next: {formatDate(schedule.nextRunAt)}
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => handleRunNow(schedule.id)}
                      title="Run Now"
                    >
                      <Play className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => handleToggle(schedule.id, schedule.enabled)}
                      title={schedule.enabled ? 'Disable' : 'Enable'}
                    >
                      {schedule.enabled ? (
                        <Pause className="h-4 w-4" />
                      ) : (
                        <CheckCircle className="h-4 w-4" />
                      )}
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => handleEdit(schedule)}
                      title="Edit"
                    >
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => handleDelete(schedule.id)}
                      title="Delete"
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Cron Help */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Cron Expression Help</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-sm text-muted-foreground space-y-2">
            <p className="font-mono">┌───────────── minute (0 - 59)</p>
            <p className="font-mono">│ ┌───────────── hour (0 - 23)</p>
            <p className="font-mono">│ │ ┌───────────── day of month (1 - 31)</p>
            <p className="font-mono">│ │ │ ┌───────────── month (1 - 12)</p>
            <p className="font-mono">│ │ │ │ ┌───────────── day of week (0 - 6) (Sunday=0)</p>
            <p className="font-mono">│ │ │ │ │</p>
            <p className="font-mono">* * * * *</p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
