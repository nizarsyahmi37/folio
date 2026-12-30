import { describe, expect, it } from "vitest";
import { checkContent } from "./content-a11y";

const rules = (source: string) => checkContent(source).map((p) => `${p.rule}:${p.level}`);

describe("content accessibility checks", () => {
  it("passes a well-written page", () => {
    expect(
      checkContent(`# Title

Read the [deployment guide](/docs/deploy).

![A chart of build times](/chart.png)

## Section

### Sub-section

<img src="/line.svg" alt="" />

<FolioVideo src="/a.mp4" title="Demo" captionsSrc="/a.vtt" transcript="Words" />
`)
    ).toEqual([]);
  });

  it("finds skipped heading levels and a second title", () => {
    expect(rules("# A\n\n### B\n\n# C\n")).toEqual(["heading-order:error", "single-h1:error"]);
  });

  it("needs alt text on images", () => {
    expect(rules("![](/a.png)\n\n<img src='/b.png' />\n")).toEqual(["image-alt:error", "image-alt:error"]);
  });

  it("finds vague and empty link text", () => {
    expect(rules("[Click here](/a) and [read more.](/b) and [](/c)\n")).toEqual([
      "link-text:error",
      "link-text:error",
      "link-text:error",
    ]);
  });

  it("needs captions, frame titles and table headers", () => {
    expect(rules('<video src="/a.mp4" />\n\n<iframe src="/x" />\n\n<table><tr><td>1</td></tr></table>\n')).toEqual([
      "media-captions:error",
      "frame-title:error",
      "table-headers:error",
    ]);
  });

  it("checks accordion title levels, choosing one when none is set", () => {
    expect(rules('# A\n\n<Accordions>\n  <Accordion title="Q">Yes</Accordion>\n</Accordions>\n')).toEqual([]);
    expect(rules('# A\n\n<Accordions>\n  <Accordion title="Q">\n    Yes\n  </Accordion>\n</Accordions>\n')).toEqual([]);
    expect(rules('# A\n\n<Accordions>\n  <Accordion title="Q" level={4}>Yes</Accordion>\n</Accordions>\n')).toEqual(["heading-order:error"]);
  });

  it("needs every table column to have a header", () => {
    expect(rules("| Option | |\n| --- | --- |\n| a | b |\n")).toEqual(["table-headers:error"]);
  });

  it("warns about diagrams without a description and sensory instructions", () => {
    expect(rules("```mermaid\ngraph TD; A-->B\n```\n\nClick the green button to go on.\n")).toEqual([
      "diagram-text:warning",
      "sensory:warning",
    ]);
  });

  it("skips what the author accepted", () => {
    expect(rules("# A\n\n{/* a11y-ignore heading-order */}\n### B\n")).toEqual([]);
    expect(checkContent("![](/a.png)\n", undefined, { ignore: ["image-alt"] })).toEqual([]);
  });
});
