import type { InsuranceApis } from "../api";
import { aidRequestWorkflow } from "./aids";
import { insuranceConfigWorkflow } from "./config";
import type { WorkflowContext } from "./context";
import { insurableEventWorkflow } from "./events";
import { contributionWorkflow, memberWorkflow } from "./members";
import { insuranceReportWorkflow } from "./reports";

export type { WorkflowContext } from "./context";

/** Assemble les ports entrants sur un contexte (UnitOfWork + Clock + Ids). */
export function insuranceApis(ctx: WorkflowContext): InsuranceApis {
  return {
    config: insuranceConfigWorkflow(ctx),
    events: insurableEventWorkflow(ctx),
    members: memberWorkflow(ctx),
    contributions: contributionWorkflow(ctx),
    aids: aidRequestWorkflow(ctx),
    reports: insuranceReportWorkflow(ctx),
  };
}
