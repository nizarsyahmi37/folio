import type { PulledFile, PullContext, SourceConfig } from "./types";

export type { PulledFile, PullContext, SourceConfig };

/**
 * Reads every file of a content source other than `fs`. Each adapter is
 * one file in this folder, loaded only when it is used.
 */
export async function pullSource(config: SourceConfig, context: Partial<PullContext> = {}): Promise<PulledFile[]> {
  const ctx: PullContext = {
    fetch: context.fetch ?? fetch,
    env: context.env ?? process.env,
    log: context.log ?? (() => {}),
  };
  switch (config.type) {
    case "remote-mdx":
      return (await import("./remote-mdx")).pullRemoteMdx(config, ctx);
    case "notion":
      return (await import("./notion")).pullNotion(config, ctx);
    case "obsidian":
      return (await import("./obsidian")).pullObsidian(config, ctx);
    case "sanity":
      return (await import("./sanity")).pullSanity(config, ctx);
    case "fs":
      throw new Error("The fs source reads content/docs directly; there is nothing to pull.");
  }
}
