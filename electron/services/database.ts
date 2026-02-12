import { PrismaClient } from '@prisma/client';
import { app } from 'electron';
import path from 'path';
import { v4 as uuid } from 'uuid';

// Initialize Prisma with SQLite database in user data folder
const dbPath = path.join(app.getPath('userData'), 'workflow-automation.db');

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: `file:${dbPath}`,
    },
  },
});

export async function initDatabase(): Promise<void> {
  try {
    await prisma.$connect();
    console.log('[Database] Connected to SQLite at:', dbPath);
  } catch (error) {
    console.error('[Database] Failed to connect:', error);
    throw error;
  }
}

export class Database {
  // =====================
  // Workflows
  // =====================

  static async getWorkflows() {
    return prisma.workflow.findMany({
      orderBy: { updatedAt: 'desc' },
    });
  }

  static async getWorkflow(id: string) {
    return prisma.workflow.findUnique({
      where: { id },
      include: {
        runs: {
          orderBy: { startedAt: 'desc' },
          take: 10,
        },
        schedules: true,
      },
    });
  }

  static async createWorkflow(data: {
    name: string;
    description?: string;
    steps?: any[];
    variables?: any;
  }) {
    return prisma.workflow.create({
      data: {
        id: uuid(),
        name: data.name,
        description: data.description || '',
        steps: JSON.stringify(data.steps || []),
        variables: JSON.stringify(data.variables || {}),
        status: 'draft',
      },
    });
  }

  static async updateWorkflow(id: string, data: Partial<{
    name: string;
    description: string;
    steps: any[];
    variables: any;
    status: string;
  }>) {
    const updateData: any = {};
    
    if (data.name !== undefined) updateData.name = data.name;
    if (data.description !== undefined) updateData.description = data.description;
    if (data.status !== undefined) updateData.status = data.status;
    if (data.steps !== undefined) updateData.steps = JSON.stringify(data.steps);
    if (data.variables !== undefined) updateData.variables = JSON.stringify(data.variables);

    return prisma.workflow.update({
      where: { id },
      data: updateData,
    });
  }

  static async deleteWorkflow(id: string) {
    await prisma.workflow.delete({
      where: { id },
    });
  }

  // =====================
  // Workflow Runs
  // =====================

  static async getWorkflowRuns(workflowId: string) {
    return prisma.workflowRun.findMany({
      where: { workflowId },
      orderBy: { startedAt: 'desc' },
    });
  }

  static async createWorkflowRun(run: {
    id: string;
    workflowId: string;
    status: string;
    startedAt: Date;
    logs?: any[];
  }) {
    return prisma.workflowRun.create({
      data: {
        id: run.id,
        workflowId: run.workflowId,
        status: run.status,
        startedAt: run.startedAt,
        logs: JSON.stringify(run.logs || []),
      },
    });
  }

  static async updateWorkflowRun(id: string, run: Partial<{
    status: string;
    completedAt: Date;
    error: string;
    logs: any[];
    currentStepIndex: number;
  }>) {
    const updateData: any = {};
    
    if (run.status !== undefined) updateData.status = run.status;
    if (run.completedAt !== undefined) updateData.completedAt = run.completedAt;
    if (run.error !== undefined) updateData.error = run.error;
    if (run.logs !== undefined) updateData.logs = JSON.stringify(run.logs);
    if (run.currentStepIndex !== undefined) updateData.currentStepIndex = run.currentStepIndex;

    return prisma.workflowRun.update({
      where: { id },
      data: updateData,
    });
  }

  // =====================
  // Schedules
  // =====================

  static async getSchedules() {
    return prisma.schedule.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        workflow: true,
      },
    });
  }

  static async getSchedule(id: string) {
    return prisma.schedule.findUnique({
      where: { id },
      include: {
        workflow: true,
      },
    });
  }

  static async createSchedule(data: {
    workflowId: string;
    name: string;
    cronExpression: string;
    timezone: string;
    enabled: boolean;
  }) {
    return prisma.schedule.create({
      data: {
        id: uuid(),
        ...data,
      },
    });
  }

  static async updateSchedule(id: string, data: Partial<{
    name: string;
    cronExpression: string;
    timezone: string;
    enabled: boolean;
    lastRunAt: Date;
    nextRunAt: Date;
  }>) {
    return prisma.schedule.update({
      where: { id },
      data,
    });
  }

  static async deleteSchedule(id: string) {
    await prisma.schedule.delete({
      where: { id },
    });
  }

  // =====================
  // Recordings
  // =====================

  static async getRecordings() {
    return prisma.recording.findMany({
      orderBy: { createdAt: 'desc' },
    });
  }

  static async getRecording(id: string) {
    return prisma.recording.findUnique({
      where: { id },
    });
  }

  static async createRecording(data: {
    id: string;
    startUrl: string;
    duration: number;
    events: any[];
    snapshots: any[];
  }) {
    return prisma.recording.create({
      data: {
        id: data.id,
        startUrl: data.startUrl,
        duration: data.duration,
        events: JSON.stringify(data.events),
        snapshots: JSON.stringify(data.snapshots),
      },
    });
  }

  static async deleteRecording(id: string) {
    await prisma.recording.delete({
      where: { id },
    });
  }
}

export { prisma };
