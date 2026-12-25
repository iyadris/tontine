import type { InsuranceApis } from "../api";
import { aidRequestWorkflow } from "./aids";
import { associationWorkflow } from "./association";
import { insuranceConfigWorkflow } from "./config";
import type { WorkflowContext } from "./context";
import { eventChangeWorkflow, insurableEventWorkflow } from "./events";
import { contributionWorkflow, memberWorkflow } from "./members";
import { periodWorkflow } from "./periods";
import { positionWorkflow } from "./positions";
import { insuranceReportWorkflow } from "./reports";
import { withdrawalWorkflow } from "./withdrawals";

export type { WorkflowContext } from "./context";

/** Assemble les ports entrants sur un contexte (UnitOfWork + Clock + Ids). */
export function insuranceApis(ctx: WorkflowContext): InsuranceApis {
  return {
    association: associationWorkflow(ctx),
    periods: periodWorkflow(ctx),
    config: insuranceConfigWorkflow(ctx),
    events: insurableEventWorkflow(ctx),
    changes: eventChangeWorkflow(ctx),
    members: memberWorkflow(ctx),
    positions: positionWorkflow(ctx),
    contributions: contributionWorkflow(ctx),
    aids: aidRequestWorkflow(ctx),
    withdrawals: withdrawalWorkflow(ctx),
    reports: insuranceReportWorkflow(ctx),
  };
}
