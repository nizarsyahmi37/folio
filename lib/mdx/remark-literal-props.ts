import type { Root } from "mdast";
import type { MdxJsxAttribute, MdxJsxFlowElement, MdxJsxTextElement } from "mdast-util-mdx-jsx";
import { visit } from "unist-util-visit";

type Node = { type: string; [key: string]: unknown };
const NOT_LITERAL = Symbol("not literal");

function evaluate(node: Node): unknown {
  switch (node.type) {
    case "Literal":
      return node.value;
    case "TemplateLiteral": {
      const { expressions, quasis } = node as unknown as {
        expressions: Node[];
        quasis: { value: { cooked: string } }[];
      };
      return expressions.length ? NOT_LITERAL : quasis.map((q) => q.value.cooked).join("");
    }
    case "UnaryExpression": {
      const { operator, argument } = node as unknown as { operator: string; argument: Node };
      const value = evaluate(argument);
      return operator === "-" && typeof value === "number" ? -value : NOT_LITERAL;
    }
    case "ArrayExpression": {
      const out: unknown[] = [];
      for (const element of (node as unknown as { elements: (Node | null)[] }).elements) {
        const value = element ? evaluate(element) : null;
        if (value === NOT_LITERAL) return NOT_LITERAL;
        out.push(value);
      }
      return out;
    }
    case "ObjectExpression": {
      const out: Record<string, unknown> = {};
      for (const prop of (node as unknown as { properties: Node[] }).properties) {
        const { key, value, computed, kind } = prop as unknown as {
          key: Node & { name?: string; value?: unknown };
          value: Node;
          computed: boolean;
          kind: string;
        };
        if (prop.type !== "Property" || computed || kind !== "init") return NOT_LITERAL;
        const name = key.type === "Identifier" ? key.name : key.value;
        const evaluated = evaluate(value);
        if (evaluated === NOT_LITERAL || name === undefined) return NOT_LITERAL;
        out[String(name)] = evaluated;
      }
      return out;
    }
    default:
      return NOT_LITERAL;
  }
}

/** The value of an attribute expression made only of literals, else `NOT_LITERAL`. */
export function literalValue(attr: MdxJsxAttribute): unknown {
  const value = attr.value;
  if (!value || typeof value === "string") return NOT_LITERAL;
  const program = value.data?.estree as { body?: Node[] } | undefined;
  const statement = program?.body?.[0] as { expression?: Node } | undefined;
  if (program?.body?.length !== 1 || !statement?.expression) return NOT_LITERAL;
  return evaluate(statement.expression);
}

/**
 * Expressions are stripped from MDX before it compiles, so no page can run
 * code. This keeps the ones that are plain data (`items={["a", "b"]}`,
 * `type={{ name: { type: "string" } }}`, `width={300}`) by turning them into
 * text: strings as they are, everything else as JSON. Components read them
 * back with `literalProp`.
 */
export function remarkLiteralProps() {
  return (tree: Root) => {
    visit(tree, (node) => {
      if (node.type !== "mdxJsxFlowElement" && node.type !== "mdxJsxTextElement") return;
      for (const attr of (node as MdxJsxFlowElement | MdxJsxTextElement).attributes) {
        if (attr.type !== "mdxJsxAttribute") continue;
        const value = literalValue(attr);
        if (value === NOT_LITERAL) continue;
        attr.value = typeof value === "string" ? value : JSON.stringify(value);
      }
    });
  };
}
