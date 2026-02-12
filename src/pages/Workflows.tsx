import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Play,
  Trash2,
  Edit,
  Plus,
  Search,
  MoreVertical,
  Calendar,
  Clock,
} from 'lucide-react';
import { formatDate } from '@/lib/utils';
import { toast } from '@/components/ui/toaster';

interface Workflow {
  id: string;
  name: string;
  description: string;
  status: string;
  createdAt: string;
  updatedAt: string;
  lastRunAt?: string;
}

export function WorkflowsPage() {
  const navigate = useNavigate();
  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [runningWorkflows, setRunningWorkflows] = useState<Set<string>>(new Set());

  useEffect(() => {
    loadWorkflows();
  }, []);

  async function loadWorkflows() {
    try {
      const data = await window.workflow.getWorkflows();
      setWorkflows(data);
    } catch (error) {
      console.error('Failed to load workflows:', error);
      toast({ title: 'Error', description: 'Failed to load workflows', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }

  async function handleRun(id: string) {
    try {
      setRunningWorkflows((prev) => new Set([...prev, id]));
      await window.workflow.runWorkflow(id);
      toast({ title: 'Success', description: 'Workflow started' });
      loadWorkflows();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    } finally {
      setRunningWorkflows((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('Are you sure you want to delete this workflow?')) return;
    
    try {
      await window.workflow.deleteWorkflow(id);
      toast({ title: 'Success', description: 'Workflow deleted' });
      loadWorkflows();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  }

  async function handleCreate() {
    try {
      const workflow = await window.workflow.createWorkflow({
        name: 'New Workflow',
        description: 'A new automation workflow',
      });
      navigate(`/workflows/${workflow.id}`);
    } catch (error: any) {
      toast({ title: 'Error', description: error.message, variant: 'destructive' });
    }
  }

  const filteredWorkflows = workflows.filter(
    (w) =>
      w.name.toLowerCase().includes(search.toLowerCase()) ||
      w.description.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Workflows</h1>
          <p className="text-muted-foreground">Manage your automation workflows</p>
        </div>
        <Button onClick={handleCreate}>
          <Plus className="h-4 w-4 mr-2" />
          New Workflow
        </Button>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search workflows..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-10"
        />
      </div>

      {/* Workflow List */}
      {loading ? (
        <div className="text-center text-muted-foreground py-12">Loading...</div>
      ) : filteredWorkflows.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-muted-foreground mb-4">
              {search ? 'No workflows match your search' : 'No workflows yet'}
            </p>
            {!search && (
              <Button onClick={handleCreate}>
                <Plus className="h-4 w-4 mr-2" />
                Create your first workflow
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredWorkflows.map((workflow) => (
            <Card key={workflow.id} className="group relative">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between">
                  <div className="flex-1 min-w-0">
                    <CardTitle className="text-lg truncate">{workflow.name}</CardTitle>
                    <CardDescription className="line-clamp-2">
                      {workflow.description || 'No description'}
                    </CardDescription>
                  </div>
                  <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => navigate(`/workflows/${workflow.id}`)}
                    >
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => handleDelete(workflow.id)}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-4 text-sm text-muted-foreground mb-4">
                  <div className="flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {formatDate(workflow.updatedAt)}
                  </div>
                  {workflow.lastRunAt && (
                    <div className="flex items-center gap-1">
                      <Play className="h-3 w-3" />
                      {formatDate(workflow.lastRunAt)}
                    </div>
                  )}
                </div>
                <div className="flex gap-2">
                  <Button
                    className="flex-1"
                    onClick={() => handleRun(workflow.id)}
                    disabled={runningWorkflows.has(workflow.id)}
                  >
                    <Play className="h-4 w-4 mr-2" />
                    {runningWorkflows.has(workflow.id) ? 'Running...' : 'Run'}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => navigate(`/scheduler?workflowId=${workflow.id}`)}
                  >
                    <Calendar className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
