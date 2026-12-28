import path from "node:path";
import { deref, isObject, refName, slugify, text, type ApiDocument, type Json } from "./document";

export type AsyncMessage = {
  id: string;
  title?: string;
  summary?: string;
  description?: string;
  contentType?: string;
  payload?: unknown;
  headers?: unknown;
  examples: unknown[];
};

export type AsyncOperation = {
  id: string;
  /** v3: `send` / `receive`; v2: `publish` / `subscribe`, as the spec says. */
  action: "send" | "receive" | "publish" | "subscribe";
  summary?: string;
  description?: string;
  messages: string[];
};

export type AsyncChannel = {
  id: string;
  address: string;
  title?: string;
  description?: string;
  parameters: { name: string; description?: string; schema?: unknown; enum?: string[]; default?: string }[];
  operations: AsyncOperation[];
  messages: AsyncMessage[];
};

function name(doc: ApiDocument) {
  return path.relative(process.cwd(), doc.__file);
}

export function asyncApiVersion(doc: ApiDocument): 2 | 3 {
  const version = typeof doc.asyncapi === "string" ? doc.asyncapi : "";
  if (version.startsWith("3.")) return 3;
  if (version.startsWith("2.")) return 2;
  throw new Error(`${name(doc)}: not an AsyncAPI 2 or 3 document`);
}

/** `protocol://host/path` for each server. */
export function asyncServers(doc: ApiDocument): { name: string; url: string; protocol?: string; description?: string }[] {
  if (!isObject(doc.servers)) return [];
  return Object.entries(doc.servers).map(([key, raw]) => {
    const s = deref<Json>(doc, raw);
    const protocol = typeof s.protocol === "string" ? s.protocol : undefined;
    const url =
      typeof s.url === "string"
        ? s.url
        : `${protocol ? `${protocol}://` : ""}${String(s.host ?? "")}${typeof s.pathname === "string" ? s.pathname : ""}`;
    return { name: key, url, protocol, description: text(s.description) };
  });
}

/** `key` names the message in a v3 channel; v2 messages have no key, so their $ref name or a made-up id stands in. */
function message(doc: ApiDocument, raw: unknown, fallbackId: string, key?: string): AsyncMessage {
  const id = key ?? (isObject(raw) && typeof raw.$ref === "string" ? refName(raw.$ref) : fallbackId);
  const m = deref<Json>(doc, raw);
  const payload = isObject(m.payload) && m.payload.schemaFormat && m.payload.schema ? m.payload.schema : m.payload;
  const examples = Array.isArray(m.examples)
    ? m.examples.map((e) => (isObject(e) && "payload" in e ? e.payload : e)).filter((e) => e !== undefined)
    : [];
  return {
    id: key ?? (typeof m.messageId === "string" ? m.messageId : typeof m.name === "string" ? m.name : id),
    ...(text(m.title) && { title: text(m.title) }),
    ...(text(m.summary) && { summary: text(m.summary) }),
    ...(text(m.description) && { description: text(m.description) }),
    ...(typeof m.contentType === "string" && { contentType: m.contentType }),
    ...(payload !== undefined && { payload }),
    ...(m.headers !== undefined && { headers: m.headers }),
    examples,
  };
}

function parameters(doc: ApiDocument, raw: unknown): AsyncChannel["parameters"] {
  if (!isObject(raw)) return [];
  return Object.entries(raw).map(([key, value]) => {
    const p = deref<Json>(doc, value);
    return {
      name: key,
      ...(text(p.description) && { description: text(p.description) }),
      ...(p.schema !== undefined && { schema: p.schema }),
      ...(Array.isArray(p.enum) && { enum: p.enum.map(String) }),
      ...(p.default !== undefined && { default: String(p.default) }),
    };
  });
}

/** Every channel with its operations and messages. */
export function listChannels(doc: ApiDocument): AsyncChannel[] {
  const version = asyncApiVersion(doc);
  const channels = isObject(doc.channels) ? doc.channels : {};
  if (version === 2) {
    return Object.entries(channels).map(([address, raw]) => {
      const c = deref<Json>(doc, raw);
      const messages = new Map<string, AsyncMessage>();
      const operations: AsyncOperation[] = [];
      for (const action of ["publish", "subscribe"] as const) {
        const op = c[action];
        if (!isObject(op)) continue;
        const list = isObject(op.message) && Array.isArray(op.message.oneOf) ? op.message.oneOf : op.message ? [op.message] : [];
        const ids = list.map((m, i) => {
          const msg = message(doc, m, `${slugify(address)}-${action}-${i + 1}`);
          messages.set(msg.id, msg);
          return msg.id;
        });
        operations.push({
          id: typeof op.operationId === "string" ? op.operationId : `${action}-${slugify(address)}`,
          action,
          ...(text(op.summary) && { summary: text(op.summary) }),
          ...(text(op.description) && { description: text(op.description) }),
          messages: ids,
        });
      }
      return {
        id: address,
        address,
        ...(text(c.description) && { description: text(c.description) }),
        parameters: parameters(doc, c.parameters),
        operations,
        messages: [...messages.values()],
      };
    });
  }
  const ops = isObject(doc.operations) ? doc.operations : {};
  return Object.entries(channels).map(([id, raw]) => {
    const c = deref<Json>(doc, raw);
    const messages = Object.entries(isObject(c.messages) ? c.messages : {}).map(([key, m]) => message(doc, m, key, key));
    const byKey = new Map(Object.keys(isObject(c.messages) ? c.messages : {}).map((key, i) => [key, messages[i].id]));
    const operations: AsyncOperation[] = [];
    for (const [opId, rawOp] of Object.entries(ops)) {
      const op = deref<Json>(doc, rawOp);
      const channelRef = isObject(op.channel) && typeof op.channel.$ref === "string" ? op.channel.$ref : "";
      if (refName(channelRef) !== id) continue;
      const ids = Array.isArray(op.messages)
        ? op.messages.map((m) => (isObject(m) && typeof m.$ref === "string" ? (byKey.get(refName(m.$ref)) ?? refName(m.$ref)) : ""))
        : messages.map((m) => m.id);
      operations.push({
        id: opId,
        action: op.action === "send" ? "send" : "receive",
        ...(text(op.summary) && { summary: text(op.summary) }),
        ...(text(op.description) && { description: text(op.description) }),
        messages: ids.filter(Boolean),
      });
    }
    return {
      id,
      address: typeof c.address === "string" ? c.address : id,
      ...(text(c.title) && { title: text(c.title) }),
      ...(text(c.description) && { description: text(c.description) }),
      parameters: parameters(doc, c.parameters),
      operations,
      messages,
    };
  });
}

export function findChannel(doc: ApiDocument, id: string): AsyncChannel {
  const channel = listChannels(doc).find((c) => c.id === id);
  if (!channel) throw new Error(`${name(doc)}: no channel "${id}"`);
  return channel;
}

export const ACTION_LABELS: Record<AsyncOperation["action"], string> = {
  send: "Send",
  receive: "Receive",
  publish: "Publish",
  subscribe: "Subscribe",
};
