import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
import { TabsClient } from "@/components/docs/mdx/tabs-client";
import { booleanProp, literalProp, numberProp } from "@/lib/mdx/literal";

type TabProps = {
  /** Label of the tab; matches an entry of the parent's `items`. */
  value?: string;
  /** `#id` in the URL selects this tab. */
  id?: string;
  children?: ReactNode;
};

/** One panel of `<Tabs>`. */
export function Tab({ children }: TabProps) {
  return <>{children}</>;
}

/**
 * Tabbed content:
 *
 * ```mdx
 * <Tabs items={["npm", "Yarn"]} groupId="pm" persist>
 *   <Tab value="npm">…</Tab>
 *   <Tab value="Yarn">…</Tab>
 * </Tabs>
 * ```
 *
 * Tabs with the same `groupId` switch together; `persist` remembers the
 * choice across visits. A tab with an `id` can be linked to as `#id`.
 */
export function Tabs({
  items,
  groupId,
  persist,
  defaultIndex,
  label,
  children,
}: {
  items?: string[] | string;
  groupId?: string;
  persist?: boolean | string;
  defaultIndex?: number | string;
  /** Accessible name of the tab list. */
  label?: string;
  children: ReactNode;
}) {
  const tabs = Children.toArray(children).filter(
    (child): child is ReactElement<TabProps> => isValidElement(child)
  );
  const names = literalProp<string[]>(items, []);
  const labels = tabs.map((tab, i) => tab.props.value ?? names[i] ?? `Tab ${i + 1}`);

  return (
    <TabsClient
      labels={labels}
      ids={tabs.map((tab) => tab.props.id)}
      groupId={groupId}
      persist={booleanProp(persist ?? false)}
      defaultIndex={numberProp(defaultIndex, 0)}
      label={label}
    >
      {tabs.map((tab) => tab.props.children)}
    </TabsClient>
  );
}
