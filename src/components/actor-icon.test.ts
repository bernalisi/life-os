import { describe, expect, it } from "vitest";
import { isAvailableProvider, providerOf } from "./actor-icon";

describe("providerOf", () => {
  it("detects Claude from its adapter, others from the handle", () => {
    expect(providerOf({ kind: "agent", handle: "assistant", adapter: "claude_routine" })).toBe("claude");
    expect(providerOf({ kind: "agent", handle: "grok", adapter: "mcp_inbox" })).toBe("grok");
    expect(providerOf({ kind: "agent", handle: "gemini-research", adapter: null })).toBe("gemini");
    expect(providerOf({ kind: "agent", handle: "n8n", adapter: "webhook" })).toBeNull();
  });

  it("lets config.provider override, and ignores humans", () => {
    expect(providerOf({ kind: "agent", handle: "bot", adapter: "webhook", config: { provider: "grok" } })).toBe("grok");
    expect(providerOf({ kind: "agent", handle: "x", config: { provider: "nope" } })).toBeNull();
    expect(providerOf({ kind: "human", handle: "grok" })).toBeNull();
  });

  it("flags Grok and Gemini as not available yet", () => {
    expect(isAvailableProvider("claude")).toBe(true);
    expect(isAvailableProvider(null)).toBe(true);
    expect(isAvailableProvider("grok")).toBe(false);
    expect(isAvailableProvider("gemini")).toBe(false);
  });
});
