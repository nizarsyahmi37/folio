import { collectLinks, resolvePath } from "@/lib/mdx/links";

/** What the graph needs of a page. */
export type GraphSourcePage = { href: string; title: string; content: string; filePath: string };

export type GraphNode = {
  href: string;
  title: string;
  /** Laid out in a unit square: 0–1 on both axes. */
  x: number;
  y: number;
  /** Links to and from other pages. */
  degree: number;
};

export type DocsGraph = {
  nodes: GraphNode[];
  /** Pairs of node indexes, `[from, to]`, one per linked pair of pages. */
  edges: [number, number][];
  /** For each node, the indexes of the pages it links to. */
  links: number[][];
};

/** The docs page a link points at, or undefined for anchors on the same page, other routes and external URLs. */
function linkTarget(url: string, from: string): string | undefined {
  if (/^[a-z][a-z\d+.-]*:/i.test(url) || url.startsWith("//")) return undefined;
  const path = url.split(/[?#]/)[0];
  if (path === "") return undefined;
  return resolvePath(path, from);
}

/**
 * The link graph of the docs: a node per page, an edge per pair of pages
 * where one links to the other, laid out with a force simulation. Links are
 * read the way `npm run validate-links` reads them (includes resolved).
 */
export function buildDocsGraph(pages: GraphSourcePage[]): DocsGraph {
  const index = new Map(pages.map((page, i) => [page.href, i]));
  const links = pages.map((page) => {
    const targets = new Set<number>();
    for (const { url } of collectLinks(page.content, page.filePath).links) {
      const href = linkTarget(url, page.href);
      const target = href === undefined ? undefined : index.get(href);
      if (target !== undefined && target !== index.get(page.href)) targets.add(target);
    }
    return [...targets].sort((a, b) => a - b);
  });

  const seen = new Set<string>();
  const edges: [number, number][] = [];
  links.forEach((targets, from) => {
    for (const to of targets) {
      const key = from < to ? `${from}:${to}` : `${to}:${from}`;
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push([from, to]);
    }
  });

  const degree = new Array<number>(pages.length).fill(0);
  for (const [a, b] of edges) {
    degree[a]++;
    degree[b]++;
  }
  const positions = layout(pages.length, edges);
  return {
    nodes: pages.map((page, i) => ({
      href: page.href,
      title: page.title,
      x: positions[i][0],
      y: positions[i][1],
      degree: degree[i],
    })),
    edges,
    links,
  };
}

/**
 * How many steps `layout` runs. Each step compares every pair of pages, so
 * big sites get fewer steps to keep the build quick.
 */
export function layoutSteps(count: number): number {
  return Math.max(40, Math.min(300, Math.floor(2e7 / (count * count))));
}

/**
 * Fruchterman–Reingold with a pull toward the middle, from a fixed spiral,
 * so the same docs always give the same picture. Runs once, at build time.
 */
export function layout(count: number, edges: [number, number][]): [number, number][] {
  if (count === 0) return [];
  if (count === 1) return [[0.5, 0.5]];
  const golden = Math.PI * (3 - Math.sqrt(5));
  const x = new Float64Array(count);
  const y = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const r = Math.sqrt((i + 0.5) / count) * 0.5;
    x[i] = Math.cos(i * golden) * r;
    y[i] = Math.sin(i * golden) * r;
  }
  const k = Math.sqrt(1 / count);
  const iterations = layoutSteps(count);
  const dx = new Float64Array(count);
  const dy = new Float64Array(count);
  let temperature = 0.1;
  const cooling = temperature / (iterations + 1);

  for (let step = 0; step < iterations; step++) {
    dx.fill(0);
    dy.fill(0);
    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        let ex = x[i] - x[j];
        let ey = y[i] - y[j];
        let dist = Math.hypot(ex, ey);
        if (dist < 1e-6) {
          ex = 1e-3 * ((i % 7) - 3 || 1);
          ey = 1e-3 * ((j % 5) - 2 || 1);
          dist = Math.hypot(ex, ey);
        }
        const force = (k * k) / dist;
        dx[i] += (ex / dist) * force;
        dy[i] += (ey / dist) * force;
        dx[j] -= (ex / dist) * force;
        dy[j] -= (ey / dist) * force;
      }
    }
    for (const [a, b] of edges) {
      const ex = x[a] - x[b];
      const ey = y[a] - y[b];
      const dist = Math.hypot(ex, ey) || 1e-6;
      const force = (dist * dist) / k;
      dx[a] -= (ex / dist) * force;
      dy[a] -= (ey / dist) * force;
      dx[b] += (ex / dist) * force;
      dy[b] += (ey / dist) * force;
    }
    for (let i = 0; i < count; i++) {
      // Gravity keeps pages without links from drifting off.
      dx[i] -= x[i] * k * 2;
      dy[i] -= y[i] * k * 2;
      const length = Math.hypot(dx[i], dy[i]);
      if (length > 0) {
        const move = Math.min(length, temperature);
        x[i] += (dx[i] / length) * move;
        y[i] += (dy[i] / length) * move;
      }
    }
    temperature -= cooling;
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < count; i++) {
    minX = Math.min(minX, x[i]);
    maxX = Math.max(maxX, x[i]);
    minY = Math.min(minY, y[i]);
    maxY = Math.max(maxY, y[i]);
  }
  const span = Math.max(maxX - minX, maxY - minY) || 1;
  const offsetX = (1 - (maxX - minX) / span) / 2;
  const offsetY = (1 - (maxY - minY) / span) / 2;
  return Array.from({ length: count }, (_, i) => [
    round(offsetX + (x[i] - minX) / span),
    round(offsetY + (y[i] - minY) / span),
  ]);
}

function round(value: number): number {
  return Math.round(value * 10000) / 10000;
}
