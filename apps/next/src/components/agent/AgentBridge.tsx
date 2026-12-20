"use client";

import type { createAgent } from "@ui-sdk/react/agent";
import { useEffect } from "react";

type Agent = ReturnType<typeof createAgent>;

interface ModelContextDocument extends Document {
  modelContext?: { registerTool?: unknown };
}

// The bridge has no destroy and tracks components as they mount, so the page
// keeps one for its lifetime.
let agent: Agent | undefined;

/**
 * Lets an agent built into the browser read and operate the page's ui-sdk
 * components through WebMCP. Browsers without `document.modelContext` load
 * nothing: the bridge is imported only once registration is possible.
 */
export function AgentBridge() {
  useEffect(() => {
    const modelContext = (document as ModelContextDocument).modelContext;
    if (typeof modelContext?.registerTool !== "function") return;

    let cancelled = false;
    let unregister: (() => void) | undefined;

    import("@ui-sdk/react/agent").then(({ createAgent, registerTools }) => {
      if (cancelled) return;
      agent ??= createAgent();
      // Controls marked data-agent-confirm, like placing an order, are left
      // to the shopper.
      unregister = registerTools(agent, { allow: (step) => !step.confirm });
    });

    return () => {
      cancelled = true;
      unregister?.();
    };
  }, []);

  return null;
}
