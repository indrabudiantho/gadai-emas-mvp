import { SFNClient, StartExecutionCommand } from '@aws-sdk/client-sfn';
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
