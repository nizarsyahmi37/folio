import {
  Children,
  cloneElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";
import { CodeGroupTabs } from "@/components/docs/mdx/code-group-tabs";

type CodeChildProps = {
  "data-title"?: string;
  "data-language"?: string;
};

/**
 * Tabs around several code blocks, labelled by each block's `title`:
 *
 * ````mdx
 * <CodeGroup>
 * ```ts title="app.ts"
 * ```
 * ```js title="app.js"
 * ```
 * </CodeGroup>
 * ````
 *
 * Groups with the same `groupId` switch together, and the choice is
 * remembered.
 */
export function CodeGroup({
  children,
  groupId,
}: {
  children: ReactNode;
  groupId?: string;
}) {
  const blocks = Children.toArray(children).filter(
    (child): child is ReactElement<CodeChildProps> => isValidElement(child)
  );
  const labels = blocks.map(
    (block, i) => block.props["data-title"] ?? block.props["data-language"] ?? `Tab ${i + 1}`
  );
  // The tab already names the block, so the title bar keeps only the language.
  const panels = blocks.map((block) => cloneElement(block, { "data-title": undefined }));

  return (
    <CodeGroupTabs labels={labels} groupId={groupId}>
      {panels}
    </CodeGroupTabs>
  );
}
