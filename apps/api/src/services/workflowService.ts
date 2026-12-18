import {
  SFNClient,
  StartExecutionCommand,
  DescribeExecutionCommand,
  GetExecutionHistoryCommand,
  DescribeStateMachineCommand,
  HistoryEvent,
} from '@aws-sdk/client-sfn';
import { env } from '../config/env';

const sfnClient = new SFNClient({
  region: env.s3Region,
  ...(env.s3AccessKeyId && env.s3SecretAccessKey
    ? {
        credentials: {
          accessKeyId: env.s3AccessKeyId,
          secretAccessKey: env.s3SecretAccessKey,
        },
      }
    : {}),
});

export interface LoanWorkflowInput {
  loanId: string;
  ticketNumber: string;
  customerId: string;
  isBlacklisted: boolean;
  ltvPercent: number;
  principalAmount: number;
  creditScore?: number;
  managerApproved?: boolean;
}

export type StepNodeStatus = 'SUCCEEDED' | 'RUNNING' | 'FAILED' | 'NOT_VISITED';

export interface WorkflowGraphNode {
  id: string;
  type: string;
  comment?: string;
  status: StepNodeStatus;
  enteredAt?: string;
  exitedAt?: string;
  input?: unknown;
  output?: unknown;
  level: number;
  column: number;
}

export interface WorkflowGraphEdge {
  from: string;
  to: string;
  label?: string;
  traversed: boolean;
}

export interface WorkflowGraphResponse {
  executionArn: string;
  executionName: string;
  stateMachineName: string;
  status: string;
  startDate?: string;
  stopDate?: string;
  startAt: string;
  nodes: WorkflowGraphNode[];
  edges: WorkflowGraphEdge[];
}

interface AslChoiceRule {
  Next?: string;
  Variable?: string;
  Default?: string;
  Or?: AslChoiceRule[];
  And?: AslChoiceRule[];
}

interface AslState {
  Type: string;
  Comment?: string;
  Next?: string;
  Default?: string;
  End?: boolean;
  Choices?: AslChoiceRule[];
}

interface AslDefinition {
  StartAt: string;
  States: Record<string, AslState>;
}

/**
 * Triggers the AWS Step Functions loan approval workflow if LOAN_WORKFLOW_ARN is configured.
 * Non-fatal: logs errors without failing SBG creation if Step Functions is unavailable.
 */
export async function startLoanApprovalWorkflow(
  payload: LoanWorkflowInput
): Promise<string | null> {
  if (!env.loanWorkflowArn) {
    return null;
  }

  try {
    const executionName = `${payload.ticketNumber}-${Date.now()}`.replace(/[^a-zA-Z0-9_-]/g, '');
    const res = await sfnClient.send(
      new StartExecutionCommand({
        stateMachineArn: env.loanWorkflowArn,
        name: executionName.slice(0, 80),
        input: JSON.stringify({
          ...payload,
          creditScore: payload.creditScore ?? 80,
          managerApproved: payload.managerApproved ?? false,
        }),
      })
    );
    return res.executionArn ?? null;
  } catch (err) {
    console.error('[StepFunctions] Failed to start loan approval workflow:', err);
    return null;
  }
}

function safeJsonParse(raw?: string): unknown {
  if (!raw) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

function summarizeChoiceLabel(rule: AslChoiceRule): string {
  if (rule.Or?.length) {
    return rule.Or.map((r) => (r.Variable ? r.Variable.replace('$.', '') : 'Kondisi')).join(' / ');
  }
  if (rule.Variable) {
    return rule.Variable.replace('$.', '');
  }
  return 'Kondisi';
}

/**
 * Fetches live AWS Step Functions execution details, history, and ASL graph definition
 * so the frontend can render an interactive Graph View.
 */
export async function getWorkflowExecutionGraph(
  executionArn: string
): Promise<WorkflowGraphResponse> {
  const execution = await sfnClient.send(new DescribeExecutionCommand({ executionArn }));
  if (!execution.stateMachineArn) {
    throw new Error('State machine ARN tidak ditemukan pada eksekusi');
  }

  const [stateMachine, historyRes] = await Promise.all([
    sfnClient.send(new DescribeStateMachineCommand({ stateMachineArn: execution.stateMachineArn })),
    sfnClient.send(new GetExecutionHistoryCommand({ executionArn, maxResults: 200 })),
  ]);

  const definition: AslDefinition = JSON.parse(stateMachine.definition || '{"StartAt":"","States":{}}');
  const events: HistoryEvent[] = historyRes.events ?? [];

  // Track status & details for every visited state from execution history
  const stateMeta = new Map<
    string,
    { status: StepNodeStatus; enteredAt?: string; exitedAt?: string; input?: unknown; output?: unknown }
  >();
  const visitedOrder: string[] = [];

  for (const ev of events) {
    const enteredName = ev.stateEnteredEventDetails?.name;
    if (enteredName) {
      visitedOrder.push(enteredName);
      stateMeta.set(enteredName, {
        status: execution.status === 'FAILED' ? 'FAILED' : 'RUNNING',
        enteredAt: ev.timestamp?.toISOString(),
        input: safeJsonParse(ev.stateEnteredEventDetails?.input),
      });
    }

    const exitedName = ev.stateExitedEventDetails?.name;
    if (exitedName) {
      const prev = stateMeta.get(exitedName);
      stateMeta.set(exitedName, {
        ...prev,
        status: 'SUCCEEDED',
        exitedAt: ev.timestamp?.toISOString(),
        output: safeJsonParse(ev.stateExitedEventDetails?.output),
      });
    }

    if (
      ev.type === 'ExecutionFailed' ||
      ev.type === 'TaskFailed' ||
      ev.type === 'TaskTimedOut'
    ) {
      const lastVisited = visitedOrder[visitedOrder.length - 1];
      if (lastVisited) {
        const prev = stateMeta.get(lastVisited);
        if (prev && prev.status !== 'SUCCEEDED') {
          stateMeta.set(lastVisited, { ...prev, status: 'FAILED' });
        }
      }
    }
  }

  // Track traversed edges from consecutive visited states
  const traversedPairs = new Set<string>();
  for (let i = 0; i < visitedOrder.length - 1; i++) {
    traversedPairs.add(`${visitedOrder[i]}->${visitedOrder[i + 1]}`);
  }

  // Extract edges from ASL definition
  const rawEdges: WorkflowGraphEdge[] = [];
  const adj = new Map<string, string[]>();

  for (const [name, state] of Object.entries(definition.States || {})) {
    const targets: Array<{ to: string; label?: string }> = [];
    if (state.Next) {
      targets.push({ to: state.Next });
    }
    if (state.Choices) {
      for (const ch of state.Choices) {
        if (ch.Next) {
          targets.push({ to: ch.Next, label: summarizeChoiceLabel(ch) });
        }
      }
    }
    if (state.Default) {
      targets.push({ to: state.Default, label: 'Default' });
    }

    // Deduplicate edges to same target
    const seen = new Set<string>();
    for (const t of targets) {
      const key = `${name}->${t.to}`;
      if (seen.has(key)) continue;
      seen.add(key);
      rawEdges.push({
        from: name,
        to: t.to,
        label: t.label,
        traversed: traversedPairs.has(key),
      });
      adj.set(name, [...(adj.get(name) ?? []), t.to]);
    }
  }

  // Compute topological levels via BFS from StartAt for clean top-down layout
  const levels = new Map<string, number>();
  if (definition.StartAt && definition.States[definition.StartAt]) {
    const queue: Array<{ id: string; depth: number }> = [{ id: definition.StartAt, depth: 0 }];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      const existing = levels.get(curr.id);
      if (existing === undefined || curr.depth > existing) {
        levels.set(curr.id, curr.depth);
        for (const nextId of adj.get(curr.id) ?? []) {
          if (curr.depth < 15) {
            queue.push({ id: nextId, depth: curr.depth + 1 });
          }
        }
      }
    }
  }

  // Assign column positions per level
  const levelBuckets = new Map<number, string[]>();
  for (const name of Object.keys(definition.States || {})) {
    const lvl = levels.get(name) ?? 0;
    levelBuckets.set(lvl, [...(levelBuckets.get(lvl) ?? []), name]);
  }

  const nodes: WorkflowGraphNode[] = Object.entries(definition.States || {}).map(([name, state]) => {
    const lvl = levels.get(name) ?? 0;
    const bucket = levelBuckets.get(lvl) ?? [name];
    const col = bucket.indexOf(name);
    const meta = stateMeta.get(name);
    return {
      id: name,
      type: state.Type,
      comment: state.Comment,
      status: meta?.status ?? 'NOT_VISITED',
      enteredAt: meta?.enteredAt,
      exitedAt: meta?.exitedAt,
      input: meta?.input,
      output: meta?.output,
      level: lvl,
      column: col,
    };
  });

  return {
    executionArn,
    executionName: execution.name ?? executionArn.split(':').pop() ?? 'execution',
    stateMachineName: stateMachine.name ?? 'StateMachine',
    status: execution.status ?? 'UNKNOWN',
    startDate: execution.startDate?.toISOString(),
    stopDate: execution.stopDate?.toISOString(),
    startAt: definition.StartAt,
    nodes,
    edges: rawEdges,
  };
}
