import { deref, isObject, refName, text, type ApiDocument, type Json } from "./document";

/**
 * One property of a schema, as the schema viewer and the Markdown export
 * show it. Children are the properties of an object (or of an array's
 * items); variants are the choices of `oneOf` / `anyOf`.
 */
export type SchemaNode = {
  name?: string;
  type: string;
  required?: boolean;
  deprecated?: boolean;
  readOnly?: boolean;
  writeOnly?: boolean;
  description?: string;
  default?: string;
  enum?: string[];
  /** Format, pattern and limits, e.g. `uuid`, `≤ 100`. */
  constraints?: string[];
  children?: SchemaNode[];
  variants?: { label: string; node: SchemaNode }[];
  /** Set when the schema refers back to one of its parents. */
  circular?: boolean;
};

type Schema = Json;

const show = (value: unknown) => (typeof value === "string" ? JSON.stringify(value) : JSON.stringify(value));

function types(schema: Schema): string[] {
  const t = schema.type;
  const list = Array.isArray(t) ? (t as string[]) : typeof t === "string" ? [t] : [];
  if (schema.nullable === true && !list.includes("null")) list.push("null");
  return list;
}

/** Properties and required names of `allOf` parts merged into one schema. */
function merged(doc: ApiDocument, schema: Schema): Schema {
  if (!Array.isArray(schema.allOf)) return schema;
  const out: Schema = { ...schema, allOf: undefined, properties: { ...(schema.properties as Json) } };
  const required = new Set<string>((schema.required as string[]) ?? []);
  for (const part of schema.allOf) {
    const resolved = merged(doc, deref<Schema>(doc, part));
    Object.assign(out.properties as Json, resolved.properties ?? {});
    for (const name of (resolved.required as string[]) ?? []) required.add(name);
    for (const key of ["type", "description", "additionalProperties", "items", "example"]) {
      if (out[key] === undefined && resolved[key] !== undefined) out[key] = resolved[key];
    }
  }
  out.required = [...required];
  if (!out.type && Object.keys(out.properties as Json).length) out.type = "object";
  return out;
}

/**
 * A short type: `string`, `Note`, `Note[]`, `"draft" | "published"`,
 * `string | null`. Named schemas (`$ref`s) show their name.
 */
export function typeLabel(doc: ApiDocument, value: unknown, depth = 0): string {
  if (isObject(value) && typeof value.$ref === "string") {
    const target = deref<Schema>(doc, value);
    const name = refName(value.$ref);
    return types(target).includes("null") ? `${name} | null` : name;
  }
  const schema = merged(doc, deref<Schema>(doc, value ?? {}));
  if (schema.const !== undefined) return show(schema.const);
  if (Array.isArray(schema.enum)) return schema.enum.map(show).join(" | ");
  for (const key of ["oneOf", "anyOf"] as const) {
    if (Array.isArray(schema[key]) && depth < 3) {
      return (schema[key] as unknown[]).map((s) => typeLabel(doc, s, depth + 1)).join(" | ");
    }
  }
  const list = types(schema);
  const base = list.filter((t) => t !== "null");
  const one = (t: string): string => {
    if (t === "array") {
      const item = typeLabel(doc, schema.items, depth + 1);
      return /[ |]/.test(item) ? `(${item})[]` : `${item}[]`;
    }
    if (t === "string" && typeof schema.format === "string") return `string<${schema.format}>`;
    if (t === "integer" && typeof schema.format === "string") return `integer<${schema.format}>`;
    return t;
  };
  const label = base.length ? base.map(one).join(" | ") : schema.properties ? "object" : schema.items ? one("array") : "any";
  return list.includes("null") ? `${label} | null` : label;
}

function constraints(schema: Schema): string[] {
  const out: string[] = [];
  const add = (cond: unknown, label: string) => cond !== undefined && out.push(label);
  add(schema.minimum, `≥ ${schema.minimum}`);
  add(schema.exclusiveMinimum, typeof schema.exclusiveMinimum === "number" ? `> ${schema.exclusiveMinimum}` : "");
  add(schema.maximum, `≤ ${schema.maximum}`);
  add(schema.exclusiveMaximum, typeof schema.exclusiveMaximum === "number" ? `< ${schema.exclusiveMaximum}` : "");
  add(schema.minLength, `length ≥ ${schema.minLength}`);
  add(schema.maxLength, `length ≤ ${schema.maxLength}`);
  add(schema.minItems, `items ≥ ${schema.minItems}`);
  add(schema.maxItems, `items ≤ ${schema.maxItems}`);
  add(schema.pattern, `pattern ${schema.pattern}`);
  if (schema.uniqueItems === true) out.push("unique items");
  return out.filter(Boolean);
}

/** The schema as a tree of named properties, for the schema viewer. */
export function schemaTree(doc: ApiDocument, value: unknown, name?: string, required?: boolean, parents: string[] = []): SchemaNode {
  const ref = isObject(value) && typeof value.$ref === "string" ? value.$ref : undefined;
  const node: SchemaNode = { ...(name !== undefined && { name }), type: typeLabel(doc, value), ...(required && { required }) };
  if (ref && parents.includes(ref)) return { ...node, circular: true };
  const chain = ref ? [...parents, ref] : parents;
  const schema = merged(doc, deref<Schema>(doc, value ?? {}));

  const description = text(schema.description) ?? (isObject(value) ? text(value.description) : undefined);
  if (description) node.description = description;
  if (schema.default !== undefined) node.default = show(schema.default);
  if (schema.deprecated === true) node.deprecated = true;
  if (schema.readOnly === true) node.readOnly = true;
  if (schema.writeOnly === true) node.writeOnly = true;
  const limits = constraints(schema);
  if (limits.length) node.constraints = limits;

  for (const key of ["oneOf", "anyOf"] as const) {
    if (Array.isArray(schema[key]) && chain.length < 12) {
      node.variants = (schema[key] as unknown[]).map((part) => ({
        label: typeLabel(doc, part),
        node: schemaTree(doc, part, undefined, undefined, chain),
      }));
    }
  }

  const target = types(schema).includes("array") || (schema.items && !schema.properties) ? deref<Schema>(doc, schema.items ?? {}) : schema;
  const itemRef = target !== schema && isObject(schema.items) && typeof schema.items.$ref === "string" ? schema.items.$ref : undefined;
  if (itemRef && chain.includes(itemRef)) return { ...node, circular: true };
  const own = target === schema ? schema : merged(doc, target);
  const props = isObject(own.properties) ? own.properties : undefined;
  if (props && chain.length < 12) {
    const requiredNames = new Set((own.required as string[]) ?? []);
    const nextChain = itemRef ? [...chain, itemRef] : chain;
    node.children = Object.entries(props).map(([key, child]) => schemaTree(doc, child, key, requiredNames.has(key), nextChain));
  }
  if (isObject(own.additionalProperties) && chain.length < 12) {
    (node.children ??= []).push(schemaTree(doc, own.additionalProperties, "[key]", false, chain));
  }
  if (target !== schema && !props && isObject(target) && (target.oneOf || target.anyOf) && !node.variants) {
    node.variants = schemaTree(doc, schema.items, undefined, undefined, chain).variants;
  }
  return node;
}

const FORMAT_EXAMPLES: Record<string, unknown> = {
  "date-time": "2026-01-15T09:30:00Z",
  date: "2026-01-15",
  time: "09:30:00",
  email: "ada@example.com",
  uri: "https://example.com",
  url: "https://example.com",
  uuid: "3fa85f64-5717-4562-b3fc-2c963f66afa6",
  hostname: "example.com",
  ipv4: "192.0.2.1",
  ipv6: "2001:db8::1",
  byte: "U3dhZ2dlcg==",
  password: "********",
};

/**
 * An example value: the schema's own example or default, else one made up
 * from its type. A request example leaves out `readOnly` properties, a
 * response example `writeOnly` ones.
 */
export function exampleValue(
  doc: ApiDocument,
  value: unknown,
  mode: "request" | "response" = "response",
  parents: string[] = []
): unknown {
  const ref = isObject(value) && typeof value.$ref === "string" ? value.$ref : undefined;
  if (ref && parents.includes(ref)) return undefined;
  const chain = ref ? [...parents, ref] : parents;
  if (chain.length > 8) return undefined;
  const schema = merged(doc, deref<Schema>(doc, value ?? {}));
  if (schema.example !== undefined) return schema.example;
  if (Array.isArray(schema.examples) && schema.examples.length) return schema.examples[0];
  if (schema.default !== undefined) return schema.default;
  if (schema.const !== undefined) return schema.const;
  if (Array.isArray(schema.enum) && schema.enum.length) return schema.enum[0];
  for (const key of ["oneOf", "anyOf"] as const) {
    if (Array.isArray(schema[key]) && schema[key].length) return exampleValue(doc, schema[key][0], mode, chain);
  }
  const type = types(schema).find((t) => t !== "null") ?? (schema.properties ? "object" : schema.items ? "array" : undefined);
  switch (type) {
    case "object": {
      const out: Json = {};
      for (const [key, child] of Object.entries((schema.properties as Json) ?? {})) {
        const childSchema = deref<Schema>(doc, child);
        if (mode === "request" && childSchema.readOnly === true) continue;
        if (mode === "response" && childSchema.writeOnly === true) continue;
        const example = exampleValue(doc, child, mode, chain);
        if (example !== undefined) out[key] = example;
      }
      if (!Object.keys(out).length && isObject(schema.additionalProperties)) {
        const example = exampleValue(doc, schema.additionalProperties, mode, chain);
        if (example !== undefined) out.key = example;
      }
      return out;
    }
    case "array": {
      const item = exampleValue(doc, schema.items, mode, chain);
      return item === undefined ? [] : [item];
    }
    case "string":
      return (typeof schema.format === "string" && FORMAT_EXAMPLES[schema.format]) || "string";
    case "integer":
      return typeof schema.minimum === "number" ? schema.minimum : 0;
    case "number":
      return typeof schema.minimum === "number" ? schema.minimum : 0;
    case "boolean":
      return true;
    default:
      return undefined;
  }
}
