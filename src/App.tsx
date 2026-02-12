import { Routes, Route, Navigate } from 'react-router-dom';
import { useEffect } from 'react';
import { Toaster } from '@/components/ui/toaster';
import { Layout } from '@/components/layout/Layout';
import { DashboardPage } from '@/pages/Dashboard';
import { WorkflowsPage } from '@/pages/Workflows';
import { WorkflowEditorPage } from '@/pages/WorkflowEditor';
import { RecorderPage } from '@/pages/Recorder';
import { SchedulerPage } from '@/pages/Scheduler';
import { TerminalPage } from '@/pages/Terminal';
import { SettingsPage } from '@/pages/Settings';
import { useAppStore } from '@/stores/app';

function App() {
  const { loadSettings } = useAppStore();

  useEffect(() => {
    loadSettings();

    // Listen for scheduler triggers
    const unsubscribe = window.workflow.on('scheduler:trigger', (data) => {
      console.log('Scheduler triggered:', data);
      // Could show a notification or auto-run workflow
    });

    return () => {
      unsubscribe();
    };
  }, [loadSettings]);

  return (
    <>
      <Layout>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/workflows" element={<WorkflowsPage />} />
          <Route path="/workflows/:id" element={<WorkflowEditorPage />} />
          <Route path="/recorder" element={<RecorderPage />} />
          <Route path="/scheduler" element={<SchedulerPage />} />
          <Route path="/terminal" element={<TerminalPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
      <Toaster />
    </>
  );
}

export default App;
