import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useAppStore } from '@/stores/app';
import {
  Workflow,
  Play,
  Video,
  Calendar,
  AlertCircle,
  CheckCircle,
  Clock,
  Zap,
} from 'lucide-react';
import { formatDate } from '@/lib/utils';

interface DashboardStats {
  totalWorkflows: number;
  activeSchedules: number;
  recentRuns: number;
  successRate: number;
}

interface RecentRun {
  id: string;
  workflowName: string;
  status: 'completed' | 'failed' | 'running';
  completedAt: string;
}

export function DashboardPage() {
  const { hasOpenAIKey, hasAnthropicKey } = useAppStore();
  const [stats, setStats] = useState<DashboardStats>({
    totalWorkflows: 0,
    activeSchedules: 0,
    recentRuns: 0,
    successRate: 0,
  });
  const [recentRuns, setRecentRuns] = useState<RecentRun[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadDashboard() {
      try {
        const workflows = await window.workflow.getWorkflows();
        const schedules = await window.workflow.scheduler.getSchedules();

        // Calculate stats
        let totalRuns = 0;
        let successfulRuns = 0;
        const runs: RecentRun[] = [];

        for (const workflow of workflows) {
          const workflowRuns = await window.workflow.getWorkflowRuns(workflow.id);
          totalRuns += workflowRuns.length;
          successfulRuns += workflowRuns.filter((r: any) => r.status === 'completed').length;

          // Get recent runs
          for (const run of workflowRuns.slice(0, 3)) {
            runs.push({
              id: run.id,
              workflowName: workflow.name,
              status: run.status,
              completedAt: run.completedAt || run.startedAt,
            });
          }
        }

        setStats({
          totalWorkflows: workflows.length,
          activeSchedules: schedules.filter((s: any) => s.enabled).length,
          recentRuns: totalRuns,
          successRate: totalRuns > 0 ? Math.round((successfulRuns / totalRuns) * 100) : 0,
        });

        setRecentRuns(
          runs.sort((a, b) => new Date(b.completedAt).getTime() - new Date(a.completedAt).getTime()).slice(0, 5)
        );
      } catch (error) {
        console.error('Failed to load dashboard:', error);
      } finally {
        setLoading(false);
      }
    }

    loadDashboard();
  }, []);

  const needsApiKey = !hasOpenAIKey && !hasAnthropicKey;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Dashboard</h1>
          <p className="text-muted-foreground">
            Welcome to Workflow Automation
          </p>
        </div>
        <div className="flex gap-3">
          <Button asChild>
            <Link to="/recorder">
              <Video className="h-4 w-4 mr-2" />
              New Recording
            </Link>
          </Button>
        </div>
      </div>

      {/* API Key Warning */}
      {needsApiKey && (
        <Card className="border-yellow-500/50 bg-yellow-500/10">
          <CardContent className="flex items-center gap-4 p-4">
            <AlertCircle className="h-5 w-5 text-yellow-500" />
            <div className="flex-1">
              <p className="font-medium">API Key Required</p>
              <p className="text-sm text-muted-foreground">
                Add an OpenAI or Anthropic API key in settings to enable AI features.
              </p>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link to="/settings">Configure</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Stats Grid */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Workflows</CardTitle>
            <Workflow className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalWorkflows}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Schedules</CardTitle>
            <Calendar className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.activeSchedules}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Runs</CardTitle>
            <Play className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.recentRuns}</div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Success Rate</CardTitle>
            <Zap className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.successRate}%</div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {/* Recent Activity */}
        <Card className="col-span-1">
          <CardHeader>
            <CardTitle>Recent Runs</CardTitle>
            <CardDescription>Latest workflow executions</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="text-muted-foreground">Loading...</p>
            ) : recentRuns.length === 0 ? (
              <p className="text-muted-foreground">No runs yet</p>
            ) : (
              <div className="space-y-4">
                {recentRuns.map((run) => (
                  <div key={run.id} className="flex items-center gap-4">
                    {run.status === 'completed' ? (
                      <CheckCircle className="h-5 w-5 text-green-500" />
                    ) : run.status === 'failed' ? (
                      <AlertCircle className="h-5 w-5 text-red-500" />
                    ) : (
                      <Clock className="h-5 w-5 text-yellow-500" />
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{run.workflowName}</p>
                      <p className="text-sm text-muted-foreground">
                        {formatDate(run.completedAt)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Quick Actions */}
        <Card className="col-span-1">
          <CardHeader>
            <CardTitle>Quick Actions</CardTitle>
            <CardDescription>Common tasks</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button asChild variant="outline" className="w-full justify-start">
              <Link to="/recorder">
                <Video className="h-4 w-4 mr-2" />
                Start Recording
              </Link>
            </Button>
            <Button asChild variant="outline" className="w-full justify-start">
              <Link to="/workflows">
                <Workflow className="h-4 w-4 mr-2" />
                View Workflows
              </Link>
            </Button>
            <Button asChild variant="outline" className="w-full justify-start">
              <Link to="/scheduler">
                <Calendar className="h-4 w-4 mr-2" />
                Manage Schedules
              </Link>
            </Button>
            <Button asChild variant="outline" className="w-full justify-start">
              <Link to="/terminal">
                <Zap className="h-4 w-4 mr-2" />
                Open Terminal
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
