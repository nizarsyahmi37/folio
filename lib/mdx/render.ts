import { createElement } from "react";
import { getMdxComponents } from "@/components/docs/mdx";
import { type CompileOptions, compileMdx } from "./compile-code";

type MdxModule = { default: (props: { components?: Record<string, unknown> }) => React.ReactNode };

/** Runs compiled MDX (next-mdx-remote's function body) with React's JSX runtime. */
async function run(code: string): Promise<MdxModule> {
  // The code is compiled for development (jsxDEV) outside production builds.
  const runtime = process.env.NODE_ENV === "production" ? await import("react/jsx-runtime") : await import("react/jsx-dev-runtime");
  const hydrate = Reflect.construct(Function, ["opts", "frontmatter", code]) as (opts: unknown, frontmatter: unknown) => MdxModule;
  return hydrate(runtime, {});
}

/**
 * Renders a page's MDX with the shared pipeline (`lang`: the language it is
 * written in; `base`: the docs URL it is shown under): the React content, the
 * headings and section text the plugins collected, and whether the page
 * has math. Uncached in memory; use `compileDoc` from `./compile`.
 */
export async function renderDoc(source: string, path: string | undefined, lang?: string, base?: string, options?: CompileOptions) {
  const { code, structure, math } = await compileMdx(source, path, options);
  const { default: Content } = await run(code);
  const content = createElement(Content, { components: getMdxComponents(lang, base) as Record<string, unknown> });
  return { content, headings: structure.headings, structure, math };
}
