import { describePlanFailure } from "./planErrors";
import { RoutePlanError, runPlan, type PlanRequest } from "./planPipeline";
import init from "./wasm/slakk_core";
import type { WorkerReply } from "./workerProtocol";

/** One plan per message. The client terminates the worker to cancel. */

const reply = (message: WorkerReply) => {
  (self as unknown as { postMessage(m: WorkerReply): void }).postMessage(message);
};

self.onmessage = async (ev: MessageEvent<PlanRequest>) => {
  try {
    await init();
    const outcome = await runPlan(ev.data, (text) => reply({ type: "progress", text }));
    reply({ type: "done", outcome });
  } catch (err) {
    const failure =
      err instanceof RoutePlanError
        ? err.failure
        : describePlanFailure(err instanceof Error ? err.message : String(err), {
            settings: ev.data.settings,
            pointCount: ev.data.points.length,
          });
    reply({ type: "failed", failure });
  }
};
