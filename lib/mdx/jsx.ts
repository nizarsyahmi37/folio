import type { MdxJsxAttribute, MdxJsxFlowElement } from "mdast-util-mdx-jsx";
import type { RootContent } from "mdast";

type AttrValue = string | number | boolean | undefined | null;

/** An MDX JSX element node, for plugins that turn markdown into components. */
export function jsxElement(
  name: string,
  attributes: Record<string, AttrValue> = {},
  children: RootContent[] = []
): MdxJsxFlowElement {
  const attrs: MdxJsxAttribute[] = [];
  for (const [key, value] of Object.entries(attributes)) {
    if (value === undefined || value === null || value === false) continue;
    attrs.push({
      type: "mdxJsxAttribute",
      name: key,
      // A bare attribute (`defaultOpen`) is `null` in the MDX tree.
      value: value === true ? null : String(value),
    });
  }
  return {
    type: "mdxJsxFlowElement",
    name,
    attributes: attrs,
    children: children as MdxJsxFlowElement["children"],
  };
}

/** A string attribute of a JSX node, or `undefined`. */
export function attribute(node: MdxJsxFlowElement, name: string): string | undefined {
  for (const attr of node.attributes) {
    if (attr.type === "mdxJsxAttribute" && attr.name === name) {
      return typeof attr.value === "string" ? attr.value : undefined;
    }
  }
  return undefined;
}
