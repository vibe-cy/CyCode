import React from "react";
import { render } from "ink";
import type { Agent } from "../agent.js";
import type { AgentConfig } from "../types.js";
import { App } from "./app.js";

export async function runTui(agent: Agent, config: AgentConfig): Promise<void> {
  const instance = render(<App agent={agent} config={config} />);
  await instance.waitUntilExit();
}
