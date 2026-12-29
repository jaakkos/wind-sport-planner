import type { PlanFailure } from "./planErrors";
import type { PlanOutcome } from "./planPipeline";

export type WorkerReply =
  | { type: "progress"; text: string }
  | { type: "done"; outcome: PlanOutcome }
  | { type: "failed"; failure: PlanFailure };
