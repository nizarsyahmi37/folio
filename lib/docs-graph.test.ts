import { describe, expect, it } from "vitest";
import { buildDocsGraph, layout } from "./docs-graph";

const page = (href: string, content: string) => ({ href, title: href, content, filePath: `${href}.mdx` });

describe("buildDocsGraph", () => {
  const pages = [
    page("/docs", "See [setup](/docs/setup) and [the guide](/docs/guide#intro)."),
    page("/docs/setup", "Back [home](/docs), [again](/docs#top), [self](#here), [out](https://example.com)."),
    page("/docs/guide", '<Card href="./setup" title="Setup" /> and [nowhere](/docs/missing).'),
    page("/docs/alone", "No links."),
  ];
  const graph = buildDocsGraph(pages);

  it("keeps links between docs pages only, one edge per pair", () => {
    expect(graph.links).toEqual([[1, 2], [0], [1], []]);
    expect(graph.edges).toEqual([
      [0, 1],
      [0, 2],
      [2, 1],
    ]);
    expect(graph.nodes.map((n) => n.degree)).toEqual([2, 2, 2, 0]);
  });

  it("lays every page out inside the unit square, the same way each time", () => {
    for (const node of graph.nodes) {
      expect(node.x).toBeGreaterThanOrEqual(0);
      expect(node.x).toBeLessThanOrEqual(1);
      expect(node.y).toBeGreaterThanOrEqual(0);
      expect(node.y).toBeLessThanOrEqual(1);
    }
    expect(buildDocsGraph(pages).nodes).toEqual(graph.nodes);
  });
});

describe("layout", () => {
  it("handles empty and single graphs", () => {
    expect(layout(0, [])).toEqual([]);
    expect(layout(1, [])).toEqual([[0.5, 0.5]]);
  });

  it("puts linked pages closer together than unlinked ones", () => {
    const [a, b, c] = layout(3, [[0, 1]]);
    const dist = (p: number[], q: number[]) => Math.hypot(p[0] - q[0], p[1] - q[1]);
    expect(dist(a, b)).toBeLessThan(dist(a, c));
    expect(dist(a, b)).toBeLessThan(dist(b, c));
  });

  it("lays out a big site quickly", () => {
    const edges: [number, number][] = Array.from({ length: 999 }, (_, i) => [i, i + 1]);
    const start = performance.now();
    expect(layout(1000, edges)).toHaveLength(1000);
    expect(performance.now() - start).toBeLessThan(5000);
  });
});
