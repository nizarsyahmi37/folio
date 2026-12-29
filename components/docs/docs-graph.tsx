"use client";

import { Maximize, Minus, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { focusRing, touchTarget } from "@/lib/a11y";
import type { GraphNode } from "@/lib/docs-graph";
import { cn } from "@/lib/utils";

type Labels = { summary: string; zoomIn: string; zoomOut: string; resetView: string };

type View = { scale: number; x: number; y: number };

const PADDING = 32;
const MIN_SCALE = 0.5;
const MAX_SCALE = 6;
/** Pages with the most links keep their names on screen. */
const LABELLED = 12;

function radius(node: GraphNode): number {
  return 3 + Math.sqrt(node.degree) * 1.6;
}

function themeColors() {
  const style = getComputedStyle(document.documentElement);
  const token = (name: string) => style.getPropertyValue(name).trim() || "currentColor";
  return {
    background: token("--background"),
    foreground: token("--foreground"),
    muted: token("--muted-foreground"),
    border: token("--border"),
    font: getComputedStyle(document.body).fontFamily || "sans-serif",
  };
}

/**
 * The docs drawn as a graph of pages and links (lib/docs-graph.ts lays it
 * out at build time). Point at a page to see its links, select it to open
 * it; drag to move around. Nothing animates. The canvas is a picture: the
 * same links are listed as text next to it (see the graph page).
 */
export function DocsGraph({
  nodes,
  edges,
  labels,
}: {
  nodes: GraphNode[];
  edges: [number, number][];
  labels: Labels;
}) {
  const router = useRouter();
  const wrapper = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [view, setView] = useState<View>({ scale: 1, x: 0, y: 0 });
  const [hovered, setHovered] = useState<number | null>(null);
  const [themeVersion, setThemeVersion] = useState(0);
  const drag = useRef<{ x: number; y: number; view: View; moved: boolean } | null>(null);

  const neighbours = useMemo(() => {
    const sets = nodes.map(() => new Set<number>());
    for (const [a, b] of edges) {
      sets[a]?.add(b);
      sets[b]?.add(a);
    }
    return sets;
  }, [nodes, edges]);
  const hubs = useMemo(
    () =>
      nodes
        .map((node, i) => [node.degree, i] as const)
        .filter(([degree]) => degree > 0)
        .sort((a, b) => b[0] - a[0])
        .slice(0, LABELLED)
        .map(([, i]) => i),
    [nodes]
  );

  // Follow the width of the column.
  useEffect(() => {
    const element = wrapper.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      const width = Math.round(entry.contentRect.width);
      setSize({ width, height: Math.round(Math.min(640, Math.max(360, width * 0.7))) });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Redraw when the light/dark mode or the preset changes.
  useEffect(() => {
    const observer = new MutationObserver(() => setThemeVersion((v) => v + 1));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "data-folio-theme"] });
    return () => observer.disconnect();
  }, []);

  const toScreen = useCallback(
    (node: GraphNode): [number, number] => {
      const side = Math.max(1, Math.min(size.width, size.height) - PADDING * 2);
      return [
        size.width / 2 + (node.x - 0.5) * side * view.scale + view.x,
        size.height / 2 + (node.y - 0.5) * side * view.scale + view.y,
      ];
    },
    [size, view]
  );

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context || size.width === 0) return;
    const ratio = window.devicePixelRatio || 1;
    element.width = size.width * ratio;
    element.height = size.height * ratio;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const colors = themeColors();
    context.clearRect(0, 0, size.width, size.height);

    const points = nodes.map(toScreen);
    const focus = hovered === null ? null : neighbours[hovered];
    const lit = (i: number) => hovered === null || i === hovered || focus!.has(i);

    context.lineWidth = 1;
    for (const [a, b] of edges) {
      const active = hovered !== null && (a === hovered || b === hovered);
      context.globalAlpha = hovered === null ? 0.9 : active ? 1 : 0.2;
      context.strokeStyle = active ? colors.foreground : colors.border;
      context.beginPath();
      context.moveTo(points[a][0], points[a][1]);
      context.lineTo(points[b][0], points[b][1]);
      context.stroke();
    }

    nodes.forEach((node, i) => {
      context.globalAlpha = lit(i) ? 1 : 0.25;
      context.fillStyle = i === hovered || (focus?.has(i) ?? false) ? colors.foreground : colors.muted;
      context.beginPath();
      context.arc(points[i][0], points[i][1], radius(node) * Math.sqrt(view.scale), 0, Math.PI * 2);
      context.fill();
    });

    context.globalAlpha = 1;
    context.font = `500 13px ${colors.font}`;
    context.textBaseline = "middle";
    context.lineJoin = "round";
    const named = hovered === null ? hubs : [hovered, ...focus!];
    // Names that would overlap one already drawn are skipped; the page
    // pointed at always gets its name.
    const taken: [number, number, number, number][] = [];
    for (const i of named) {
      const [px, py] = points[i];
      const tx = px + radius(nodes[i]) * Math.sqrt(view.scale) + 5;
      const box: [number, number, number, number] = [tx - 2, py - 9, tx + context.measureText(nodes[i].title).width + 2, py + 9];
      if (i !== hovered && taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) continue;
      taken.push(box);
      context.lineWidth = 4;
      context.strokeStyle = colors.background;
      context.strokeText(nodes[i].title, tx, py);
      context.fillStyle = colors.foreground;
      context.fillText(nodes[i].title, tx, py);
    }
  }, [nodes, edges, size, view, hovered, themeVersion, toScreen, neighbours, hubs]);

  const nodeAt = (clientX: number, clientY: number): number | null => {
    const rect = canvas.current?.getBoundingClientRect();
    if (!rect) return null;
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    let best: number | null = null;
    let bestDistance = Infinity;
    nodes.forEach((node, i) => {
      const [px, py] = toScreen(node);
      const distance = Math.hypot(px - x, py - y);
      // A generous target, for touch too.
      if (distance <= Math.max(12, radius(node) * Math.sqrt(view.scale) + 6) && distance < bestDistance) {
        best = i;
        bestDistance = distance;
      }
    });
    return best;
  };

  const zoom = useCallback(
    (factor: number) =>
      setView((current) => {
        const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, current.scale * factor));
        const applied = scale / current.scale;
        return { scale, x: current.x * applied, y: current.y * applied };
      }),
    []
  );

  // Pinch, or ctrl/⌘ + scroll, zooms; plain scrolling still scrolls the
  // page. A native listener, since React's wheel listener can't cancel.
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      zoom(event.deltaY < 0 ? 1.15 : 1 / 1.15);
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [zoom]);

  const buttonClass = cn(
    touchTarget,
    focusRing,
    "rounded-md border border-border bg-background text-foreground transition-colors hover:bg-muted"
  );

  return (
    <div ref={wrapper} className="relative not-prose my-6 overflow-hidden rounded-lg border border-border bg-background">
      <canvas
        ref={canvas}
        role="img"
        aria-label={labels.summary}
        style={{ width: size.width || "100%", height: size.height || 360, touchAction: "none" }}
        className={cn("block", hovered !== null ? "cursor-pointer" : "cursor-grab")}
        onPointerDown={(event) => {
          drag.current = { x: event.clientX, y: event.clientY, view, moved: false };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          const current = drag.current;
          if (current) {
            const dx = event.clientX - current.x;
            const dy = event.clientY - current.y;
            if (current.moved || Math.hypot(dx, dy) > 4) {
              current.moved = true;
              setView({ ...current.view, x: current.view.x + dx, y: current.view.y + dy });
              return;
            }
          }
          setHovered(nodeAt(event.clientX, event.clientY));
        }}
        onPointerUp={(event) => {
          const current = drag.current;
          drag.current = null;
          if (current && !current.moved) {
            const hit = nodeAt(event.clientX, event.clientY);
            if (hit !== null) router.push(nodes[hit].href);
          }
        }}
        onPointerLeave={() => {
          if (!drag.current) setHovered(null);
        }}
      />
      <div className="absolute end-2 top-2 flex gap-1">
        <button type="button" className={buttonClass} onClick={() => zoom(1.4)} aria-label={labels.zoomIn}>
          <Plus aria-hidden className="size-4" />
        </button>
        <button type="button" className={buttonClass} onClick={() => zoom(1 / 1.4)} aria-label={labels.zoomOut}>
          <Minus aria-hidden className="size-4" />
        </button>
        <button
          type="button"
          className={buttonClass}
          onClick={() => setView({ scale: 1, x: 0, y: 0 })}
          aria-label={labels.resetView}
        >
          <Maximize aria-hidden className="size-4" />
        </button>
      </div>
    </div>
  );
}
