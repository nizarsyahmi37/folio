import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  buildClientSchema,
  buildSchema,
  getNamedType,
  isEnumType,
  isInputObjectType,
  isInterfaceType,
  isLeafType,
  isNonNullType,
  isObjectType,
  isScalarType,
  isUnionType,
  printType,
  type GraphQLArgument,
  type GraphQLField,
  type GraphQLInputField,
  type GraphQLNamedType,
  type GraphQLSchema,
} from "graphql";
import { resolveSpecPath, slugify } from "./document";

/** The last version read of each file, with its contents hash. */
const cache = new Map<string, { hash: string; value: GraphQLSchema }>();

/** A schema from SDL (`.graphql`, `.gql`) or introspection JSON. */
export function loadGraphQLSchema(file: string): GraphQLSchema {
  const full = resolveSpecPath(file);
  const source = fs.readFileSync(/*turbopackIgnore: true*/ full, "utf8");
  const hash = createHash("sha1").update(source).digest("hex");
  const hit = cache.get(full);
  if (hit?.hash === hash) return hit.value;
  let schema: GraphQLSchema;
  try {
    if (/\.json$/i.test(full)) {
      const json = JSON.parse(source);
      schema = buildClientSchema(json.data ?? json);
    } else {
      schema = buildSchema(source);
    }
  } catch (error) {
    throw new Error(`${path.relative(process.cwd(), full)}: ${(error as Error).message}`);
  }
  cache.set(full, { hash, value: schema });
  return schema;
}

export type GraphQLKind = "query" | "mutation" | "subscription" | "type";

export type GraphQLEntry = { kind: GraphQLKind; name: string; description?: string };

const BUILT_IN = new Set(["String", "Int", "Float", "Boolean", "ID"]);

/** Root fields and the named types users declared, for page generation. */
export function listGraphQLEntries(schema: GraphQLSchema): GraphQLEntry[] {
  const out: GraphQLEntry[] = [];
  const roots = [
    ["query", schema.getQueryType()],
    ["mutation", schema.getMutationType()],
    ["subscription", schema.getSubscriptionType()],
  ] as const;
  const rootNames = new Set<string>();
  for (const [kind, type] of roots) {
    if (!type) continue;
    rootNames.add(type.name);
    for (const field of Object.values(type.getFields())) {
      out.push({ kind, name: field.name, description: field.description ?? undefined });
    }
  }
  for (const type of Object.values(schema.getTypeMap())) {
    if (type.name.startsWith("__") || BUILT_IN.has(type.name) || rootNames.has(type.name)) continue;
    out.push({ kind: "type", name: type.name, description: type.description ?? undefined });
  }
  return out;
}

export const KIND_FOLDERS: Record<GraphQLKind, string> = {
  query: "queries",
  mutation: "mutations",
  subscription: "subscriptions",
  type: "types",
};

/** Page file name for an entry: `NoteConnection` → `note-connection`. */
export function entrySlug(entry: { name: string }): string {
  return slugify(entry.name);
}

export function rootField(schema: GraphQLSchema, kind: Exclude<GraphQLKind, "type">, name: string): GraphQLField<unknown, unknown> {
  const root = kind === "query" ? schema.getQueryType() : kind === "mutation" ? schema.getMutationType() : schema.getSubscriptionType();
  const field = root?.getFields()[name];
  if (!field) throw new Error(`GraphQL schema has no ${kind} "${name}"`);
  return field;
}

export function namedType(schema: GraphQLSchema, name: string): GraphQLNamedType {
  const type = schema.getType(name);
  if (!type) throw new Error(`GraphQL schema has no type "${name}"`);
  return type;
}

/** `notes(first: Int = 20): NoteConnection!` */
export function fieldSignature(field: GraphQLField<unknown, unknown>, kind?: string): string {
  const args = field.args.map(argumentSignature);
  const list = args.length > 2 || args.join(", ").length > 60 ? `(\n  ${args.join(",\n  ")}\n)` : args.length ? `(${args.join(", ")})` : "";
  return `${kind ? `${kind} ` : ""}${field.name}${list}: ${String(field.type)}`;
}

function argumentSignature(arg: GraphQLArgument): string {
  const value = arg.defaultValue === undefined ? "" : ` = ${JSON.stringify(arg.defaultValue)}`;
  return `${arg.name}: ${String(arg.type)}${value}`;
}

export function typeDefinition(type: GraphQLNamedType): string {
  return printType(type);
}

export type Row = { type: string; description?: string; default?: string; required?: boolean; deprecated?: boolean };

export function argumentRows(args: readonly (GraphQLArgument | GraphQLInputField)[]): Record<string, Row> {
  return Object.fromEntries(
    args.map((arg) => [
      arg.name,
      {
        type: String(arg.type),
        ...(arg.description && { description: arg.description }),
        ...(arg.defaultValue !== undefined && { default: JSON.stringify(arg.defaultValue) }),
        ...(isNonNullType(arg.type) && arg.defaultValue === undefined && { required: true }),
        ...(arg.deprecationReason && { deprecated: true }),
      },
    ])
  );
}

/** Fields of an object, interface or input type, or values of an enum. */
export function memberRows(type: GraphQLNamedType): Record<string, Row> | undefined {
  if (isObjectType(type) || isInterfaceType(type)) {
    return Object.fromEntries(
      Object.values(type.getFields()).map((field) => [
        field.args.length ? `${field.name}(${field.args.map((a) => a.name).join(", ")})` : field.name,
        {
          type: String(field.type),
          ...(field.description && { description: field.description }),
          ...(isNonNullType(field.type) && { required: true }),
          ...(field.deprecationReason && { deprecated: true }),
        },
      ])
    );
  }
  if (isInputObjectType(type)) return argumentRows(Object.values(type.getFields()));
  if (isEnumType(type)) {
    return Object.fromEntries(
      type.getValues().map((value) => [
        value.name,
        { type: "enum value", ...(value.description && { description: value.description }), ...(value.deprecationReason && { deprecated: true }) },
      ])
    );
  }
  return undefined;
}

/** What the reader sees as the kind of a type: Object, Input, Enum, ... */
export function typeKindLabel(type: GraphQLNamedType): string {
  if (isObjectType(type)) return "Object";
  if (isInterfaceType(type)) return "Interface";
  if (isUnionType(type)) return "Union";
  if (isEnumType(type)) return "Enum";
  if (isInputObjectType(type)) return "Input";
  if (isScalarType(type)) return "Scalar";
  return "Type";
}

/** The type names a type or field refers to, for "See also" links. */
export function relatedTypes(field: GraphQLField<unknown, unknown> | GraphQLNamedType): string[] {
  const names = new Set<string>();
  const add = (t: Parameters<typeof getNamedType>[0]) => {
    const named = getNamedType(t);
    if (named && !BUILT_IN.has(named.name) && !named.name.startsWith("__")) names.add(named.name);
  };
  if ("args" in field && "type" in field) {
    add(field.type);
    for (const arg of field.args) add(arg.type);
  } else if (isObjectType(field) || isInterfaceType(field) || isInputObjectType(field)) {
    for (const f of Object.values(field.getFields())) add(f.type);
  } else if (isUnionType(field)) {
    for (const t of field.getTypes()) names.add(t.name);
  }
  if (!("args" in field)) names.delete(field.name);
  return [...names];
}

function placeholder(typeName: string): string {
  return { Int: "10", Float: "1.5", Boolean: "true", ID: '"1"', String: '"text"' }[typeName] ?? '"value"';
}

function selection(type: GraphQLNamedType, depth: number, indent: string): string {
  if (isLeafType(type)) return "";
  if (isUnionType(type)) {
    const parts = type.getTypes().map((t) => `${indent}  ... on ${t.name}${selection(t, depth - 1, `${indent}  `) || " { __typename }"}`);
    return ` {\n${indent}  __typename\n${parts.join("\n")}\n${indent}}`;
  }
  if (!isObjectType(type) && !isInterfaceType(type)) return "";
  const lines: string[] = [];
  for (const field of Object.values(type.getFields())) {
    if (field.args.some((a) => isNonNullType(a.type))) continue;
    const named = getNamedType(field.type);
    if (isLeafType(named)) lines.push(`${indent}  ${field.name}`);
    else if (depth > 1) {
      const inner = selection(named, depth - 1, `${indent}  `);
      if (inner) lines.push(`${indent}  ${field.name}${inner}`);
    }
  }
  if (!lines.length) lines.push(`${indent}  __typename`);
  return ` {\n${lines.join("\n")}\n${indent}}`;
}

/** An example operation for a root field, with variables for its required arguments. */
export function exampleOperation(kind: Exclude<GraphQLKind, "type">, field: GraphQLField<unknown, unknown>): { query: string; variables?: string } {
  const required = field.args.filter((a) => isNonNullType(a.type) && a.defaultValue === undefined);
  const vars = required.map((a) => `$${a.name}: ${String(a.type)}`);
  const args = required.map((a) => `${a.name}: $${a.name}`);
  const opName = field.name.charAt(0).toUpperCase() + field.name.slice(1);
  const query = `${kind} ${opName}${vars.length ? `(${vars.join(", ")})` : ""} {\n  ${field.name}${args.length ? `(${args.join(", ")})` : ""}${selection(getNamedType(field.type), 2, "  ")}\n}`;
  if (!required.length) return { query };
  const values = required.map((a) => {
    const named = getNamedType(a.type);
    const value = isInputObjectType(named)
      ? `{ ${Object.values(named.getFields())
          .filter((f) => isNonNullType(f.type))
          .map((f) => `"${f.name}": ${placeholder(getNamedType(f.type).name)}`)
          .join(", ")} }`
      : isEnumType(named)
        ? JSON.stringify(named.getValues()[0]?.name ?? "")
        : placeholder(named.name);
    return `  "${a.name}": ${value}`;
  });
  return { query, variables: `{\n${values.join(",\n")}\n}` };
}
