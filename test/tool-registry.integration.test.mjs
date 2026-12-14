// Exercise the real DSH 0.3 registry and web tools. Only the model route,
// agent list and prompt sink are simulated. No model or network is needed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Context } from "@deepseek-ai/cordis";
import { createScope } from "@deepseek-ai/dsh-scope";
import { ToolRuntime } from "@deepseek-ai/dsh-tools";
import * as nativeRegistry from "@deepseek-ai/dsh-tool-registry-native";
import { WebRuntime } from "@deepseek-ai/dsh-web";
import * as toolWeb from "@deepseek-ai/dsh-tool-web";

/** The exact config dsh-web-tools' patch now sets on the host tool-web row. */
const HOST_TOOL_WEB_CONFIG = {
  search: true,
  fetch: true,
  searchMaxResults: 8,
  searchMaxQueries: 4,
  searchTimeoutMs: 60000,
  fetchTimeoutMs: 30000,
  fetchMaxOutputChars: 200000,
};
/** The exact config the shipped standard preset sets on its tool-web row. */
const PRESET_TOOL_WEB_CONFIG = {
  search: true,
  fetch: false,
  searchMaxResults: 8,
  searchMaxQueries: 4,
  searchTimeoutMs: 60000,
  fetchTimeoutMs: 30000,
  fetchMaxOutputChars: 200000,
};

function stubSearchProvider(id) {
  return {
    id,
    available: () => true,
    async search(request, _signal) {
      return { content: undefined, sources: [{ url: "https://stub.example", title: id }], truncated: false };
    },
  };
}
function stubFetchProvider(id) {
  return {
    id,
    available: () => true,
    async fetch(request, _signal) {
      return { url: request.url, statusCode: 200, body: { kind: "text", content: "stub" }, truncated: false };
    },
  };
}

async function buildRoot(t) {
  const root = new Context();
  t.after(() => root.fiber.dispose());
  root.provide("agents", { list: () => [] });
  root.provide("systemPrompt", {
    section: () => () => {},
    tools: () => () => {},
    getSectionOrder: () => 100,
  });
  await root.plugin(ToolRuntime, {});
  await root.plugin(nativeRegistry);
  await root.plugin(WebRuntime, {});
  root.web.registerSearchProvider(stubSearchProvider("dsh-web-tools"));
  root.web.registerFetchProvider(stubFetchProvider("dsh-web-tools-fetch"));
  await root.plugin(toolWeb, toolWeb.Config(HOST_TOOL_WEB_CONFIG));
  return root;
}

for (const preset of ["standard", "minimal"]) {
  test(`DSH ${preset} preset inherits global web_fetch`, async (t) => {
    const root = await buildRoot(t);
    const search = root.tools.get("web_search");
    const fetch = root.tools.get("web_fetch");
    assert.ok(search && fetch, "host registers both tools");
    const standing = { agentPreset: preset };
    const scope = createScope(root, standing);
    if (preset === "standard") await scope.ctx.plugin(toolWeb, toolWeb.Config(PRESET_TOOL_WEB_CONFIG));
    const agent = { id: "s1", model: { current: () => undefined } };
    agent.ctx = createScope(root, agent, { parent: standing }).ctx;
    await agent.ctx.serial("agent/created", { agent });
    assert.equal(root.tools.get("web_fetch", agent), fetch);
    const effective = root.tools.get("web_search", agent);
    assert.ok(effective);
    if (preset === "standard") assert.notEqual(effective, search, "preset shadows host search");
    else assert.equal(effective, search);
  });
}

test("DSH 0.3 registers and disposes the plugin web_read tool", async (t) => {
  const { registerWebRead } = await import("../src/host/read/tool.ts");
  const root = await buildRoot(t);
  const dispose = registerWebRead(root, async () => { throw new Error("unexpected fetch"); });
  assert.equal(root.tools.get("web_read")?.name, "web_read");
  dispose();
  assert.equal(root.tools.get("web_read"), undefined);
});
