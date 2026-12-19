import { act, render, waitFor } from "@testing-library/react";
import { settle } from "@ui-sdk/core/testing";
import { createAgent, registerTools } from "@ui-sdk/react/agent";
import { describe, expect, it } from "vitest";
import { AgentBridge } from "@/components/agent/AgentBridge";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

interface Tool {
  name: string;
  execute: (input: unknown) => Promise<unknown>;
}

// One bridge per file: it tracks every ui-sdk component that mounts.
const agent = createAgent();

function installModelContext() {
  const tools = new Map<string, Tool>();
  Object.assign(document, {
    modelContext: {
      registerTool: async (tool: Tool) => {
        tools.set(tool.name, tool);
      },
    },
  });
  return tools;
}

describe("AgentBridge", () => {
  it("renders nothing and loads nothing without WebMCP", () => {
    Reflect.deleteProperty(document, "modelContext");
    const { container } = render(<AgentBridge />);
    expect(container).toBeEmptyDOMElement();
  });

  it("registers snapshot, query and act through WebMCP", async () => {
    const tools = installModelContext();
    render(<AgentBridge />);
    await waitFor(() => expect(tools.has("snapshot")).toBe(true));
    expect(tools.has("act")).toBe(true);
    expect(tools.has("query")).toBe(true);
    Reflect.deleteProperty(document, "modelContext");
  });
});

describe("agent bridge on storefront controls", () => {
  it("names every control and leaves confirm-marked buttons to the person", async () => {
    render(
      <>
        <RadioGroup aria-label="Shipping method" defaultValue="standard">
          <label>
            <RadioGroupItem value="standard" />
            Standard
          </label>
          <label>
            <RadioGroupItem value="express" />
            Express
          </label>
        </RadioGroup>
        <Button data-agent-confirm="Place Order">Place Order</Button>
      </>,
    );
    await act(async () => {
      await settle();
    });

    const entries = agent
      .snapshot()
      .filter(
        (entry) =>
          !entry.offPage &&
          entry.component !== "more" &&
          entry.component !== "closed",
      );
    expect(entries.length).toBeGreaterThan(0);
    for (const entry of entries) expect(entry.label).toBeTruthy();

    const tools = installModelContext();
    const unregister = registerTools(agent, {
      allow: (step) => !step.confirm,
    });
    await waitFor(() => expect(tools.has("act")).toBe(true));

    const placeOrder = entries.find((entry) => entry.label === "Place Order");
    expect(placeOrder).toBeDefined();
    const result = await tools.get("act")?.execute({
      steps: [{ ref: placeOrder?.ref, action: "press" }],
    });
    expect(result).toMatchObject({
      ok: false,
      error: { message: expect.stringContaining("refused press") },
    });

    unregister();
    Reflect.deleteProperty(document, "modelContext");
  });
});
