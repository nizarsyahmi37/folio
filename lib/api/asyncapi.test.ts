import { describe, expect, it } from "vitest";
import { asyncApiVersion, asyncServers, listChannels } from "./asyncapi";
import type { ApiDocument } from "./document";

const v3 = {
  __file: "/events.yaml",
  asyncapi: "3.0.0",
  servers: { prod: { host: "events.example.com", pathname: "/v1", protocol: "wss" } },
  channels: {
    orders: {
      address: "orders/{orderId}",
      parameters: { orderId: { description: "The order" } },
      messages: { created: { $ref: "#/components/messages/OrderCreated" } },
    },
  },
  operations: {
    onOrder: { action: "receive", channel: { $ref: "#/channels/orders" }, summary: "Order events" },
  },
  components: {
    messages: { OrderCreated: { title: "Order created", payload: { type: "object", properties: { id: { type: "string" } } } } },
  },
} as unknown as ApiDocument;

const v2 = {
  __file: "/events2.yaml",
  asyncapi: "2.6.0",
  servers: { prod: { url: "mqtt://broker.example.com", protocol: "mqtt" } },
  channels: {
    "user/signedup": {
      subscribe: {
        operationId: "onSignup",
        message: { oneOf: [{ name: "signup", payload: { type: "string" } }, { name: "retry", payload: { type: "string" } }] },
      },
    },
  },
} as unknown as ApiDocument;

describe("asyncapi", () => {
  it("detects the version", () => {
    expect(asyncApiVersion(v3)).toBe(3);
    expect(asyncApiVersion(v2)).toBe(2);
    expect(() => asyncApiVersion({ __file: "/x", openapi: "3.1.0" } as unknown as ApiDocument)).toThrow();
  });

  it("builds server URLs", () => {
    expect(asyncServers(v3).map((s) => s.url)).toEqual(["wss://events.example.com/v1"]);
    expect(asyncServers(v2).map((s) => s.url)).toEqual(["mqtt://broker.example.com"]);
  });

  it("reads v3 channels with their operations and messages", () => {
    const [orders] = listChannels(v3);
    expect(orders.address).toBe("orders/{orderId}");
    expect(orders.parameters.map((p) => p.name)).toEqual(["orderId"]);
    expect(orders.operations).toMatchObject([{ id: "onOrder", action: "receive", messages: ["created"] }]);
    expect(orders.messages[0]).toMatchObject({ id: "created", title: "Order created" });
  });

  it("reads v2 channels and oneOf messages", () => {
    const [channel] = listChannels(v2);
    expect(channel.address).toBe("user/signedup");
    expect(channel.operations[0]).toMatchObject({ id: "onSignup", action: "subscribe" });
    expect(channel.messages.map((m) => m.id)).toEqual(["signup", "retry"]);
  });
});
