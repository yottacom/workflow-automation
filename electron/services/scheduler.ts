import cron from 'node-cron';
import parser from 'cron-parser';
import { Database } from './database';
import { getMainWindow } from '../main';

interface Schedule {
  id: string;
  workflowId: string;
  name: string;
  cronExpression: string;
  timezone: string;
  enabled: boolean;
  lastRunAt?: Date;
  nextRunAt?: Date;
}

interface ScheduledJob {
  task: cron.ScheduledTask;
  schedule: Schedule;
}

export class WorkflowScheduler {
  private jobs: Map<string, ScheduledJob> = new Map();
  private isRunning: boolean = false;

  async start(): Promise<void> {
    if (this.isRunning) return;
    this.isRunning = true;
    
    console.log('[Scheduler] Starting...');
    await this.reload();
  }

  stop(): void {
    console.log('[Scheduler] Stopping...');
    this.isRunning = false;
    
    for (const [id, job] of this.jobs) {
      job.task.stop();
    }
    this.jobs.clear();
  }

  async reload(): Promise<void> {
    if (!this.isRunning) return;

    console.log('[Scheduler] Reloading schedules...');

    // Stop existing jobs
    for (const job of this.jobs.values()) {
      job.task.stop();
    }
    this.jobs.clear();

    // Load enabled schedules
    const schedules = await Database.getSchedules();
    
    for (const schedule of schedules) {
      if (schedule.enabled) {
        this.createJob(schedule);
      }
    }

    console.log(`[Scheduler] Loaded ${this.jobs.size} active schedules`);
  }

  private createJob(schedule: Schedule): void {
    try {
      // Validate cron expression
      if (!cron.validate(schedule.cronExpression)) {
        console.error(`[Scheduler] Invalid cron expression for ${schedule.name}: ${schedule.cronExpression}`);
        return;
      }

      const task = cron.schedule(schedule.cronExpression, async () => {
        console.log(`[Scheduler] Triggering workflow: ${schedule.name}`);
        await this.triggerWorkflow(schedule);
      }, {
        timezone: schedule.timezone || 'UTC',
      });

      this.jobs.set(schedule.id, { task, schedule });

      // Calculate and update next run time
      try {
        const interval = parser.parseExpression(schedule.cronExpression, {
          tz: schedule.timezone || 'UTC',
        });
        const nextRun = interval.next().toDate();
        Database.updateSchedule(schedule.id, { nextRunAt: nextRun });
        console.log(`[Scheduler] Created job for ${schedule.name}, next run: ${nextRun}`);
      } catch (e) {
        console.log(`[Scheduler] Created job for ${schedule.name}`);
      }
    } catch (error) {
      console.error(`[Scheduler] Failed to create job for ${schedule.name}:`, error);
    }
  }

  private async triggerWorkflow(schedule: Schedule): Promise<void> {
    try {
      // Update last run time
      await Database.updateSchedule(schedule.id, { lastRunAt: new Date() });

      // Calculate and update next run time
      try {
        const interval = parser.parseExpression(schedule.cronExpression, {
          tz: schedule.timezone || 'UTC',
        });
        const nextRun = interval.next().toDate();
        await Database.updateSchedule(schedule.id, { nextRunAt: nextRun });
      } catch (e) {
        // Ignore parse errors
      }

      // Notify renderer to run workflow
      getMainWindow()?.webContents.send('scheduler:trigger', {
        scheduleId: schedule.id,
        workflowId: schedule.workflowId,
        scheduleName: schedule.name,
      });

    } catch (error) {
      console.error(`[Scheduler] Error triggering workflow:`, error);
    }
  }

  getNextRun(scheduleId: string): Date | null {
    const job = this.jobs.get(scheduleId);
    if (!job) return null;
    
    try {
      const interval = parser.parseExpression(job.schedule.cronExpression, {
        tz: job.schedule.timezone || 'UTC',
      });
      return interval.next().toDate();
    } catch {
      return null;
    }
  }

  isActive(scheduleId: string): boolean {
    return this.jobs.has(scheduleId);
  }
}

// Scheduler service for IPC handlers
export class SchedulerService {
  async getSchedules(): Promise<Schedule[]> {
    return Database.getSchedules();
  }

  async create(data: { workflowId: string; name: string; cronExpression: string; timezone?: string }): Promise<Schedule> {
    const schedule = await Database.createSchedule({
      workflowId: data.workflowId,
      name: data.name,
      cronExpression: data.cronExpression,
      timezone: data.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone,
      enabled: true,
    });

    return schedule;
  }

  async update(id: string, data: Partial<Schedule>): Promise<Schedule> {
    return Database.updateSchedule(id, data);
  }

  async delete(id: string): Promise<void> {
    await Database.deleteSchedule(id);
  }

  async enable(id: string): Promise<void> {
    await Database.updateSchedule(id, { enabled: true });
  }

  async disable(id: string): Promise<void> {
    await Database.updateSchedule(id, { enabled: false });
  }

  async runNow(id: string): Promise<any> {
    const schedule = await Database.getSchedule(id);
    if (!schedule) throw new Error('Schedule not found');

    // Notify renderer to run workflow immediately
    getMainWindow()?.webContents.send('scheduler:trigger', {
      scheduleId: schedule.id,
      workflowId: schedule.workflowId,
      scheduleName: schedule.name,
      manual: true,
    });

    return { triggered: true };
  }
}
