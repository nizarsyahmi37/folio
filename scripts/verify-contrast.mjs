import { readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { formatHex, interpolate, parse, wcagContrast } from "culori";
import { createHighlighter } from "shiki";
import { CODE_BACKGROUNDS, codeThemes } from "../lib/mdx/code-themes.ts";
import { THEME_IMAGE_COLORS, THEMES } from "../lib/themes.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const css = readFileSync(join(root, "app/globals.css"), "utf8");
const presetCss = readFileSync(join(root, "app/themes.css"), "utf8");

function extractBlock(source, selector) {
  const re = new RegExp(`(?:^|\\n)${selector}\\s*\\{([^}]+)\\}`, "s");
  const match = source.match(re);
  if (!match) return undefined;
  const tokens = {};
  for (const line of match[1].split("\n")) {
    const m = line.match(/^\s*--([a-z0-9-]+):\s*([^;]+);/);
    if (m) tokens[m[1]] = m[2].trim();
  }
  return tokens;
}

const paper = { light: extractBlock(css, ":root"), dark: extractBlock(css, "\\.dark") };

/**
 * Every preset in lib/themes.ts, light and dark: `paper` from globals.css,
 * the others from themes.css on top of paper (tokens a preset leaves out
 * stay paper's).
 */
const themes = THEMES.flatMap((preset) => {
  if (preset === "paper") {
    return [
      ["paper light", paper.light],
      ["paper dark", paper.dark],
    ];
  }
  const sel = `:root\\[data-folio-theme="${preset}"\\]`;
  const light = extractBlock(presetCss, sel);
  const dark = extractBlock(presetCss, `${sel}\\.dark`);
  if (!light || !dark) {
    console.log(`✗ [${preset}] app/themes.css has no light or dark block for this preset`);
    process.exitCode = 1;
    return [];
  }
  return [
    [`${preset} light`, { ...paper.light, ...light }],
    [`${preset} dark`, { ...paper.dark, ...dark }],
  ];
});

function ratio(fg, bg) {
  return wcagContrast(parse(fg), parse(bg));
}

/** Opaque color from `top` at `alpha` over `bottom` (sRGB). */
function composite(bottom, top, alpha) {
  return interpolate([parse(bottom), parse(top)])(alpha);
}

/** Text pairs that must meet 7:1 (WCAG 2.1 AAA 1.4.6). */
function textPairs(theme, t) {
  const bg = t.background;
  return [
    ["foreground on background", t.foreground, bg],
    ["muted-foreground on background", t["muted-foreground"], bg],
    ["foreground on card", t["card-foreground"], t.card],
    ["foreground on popover", t["popover-foreground"], t.popover],
    ["foreground on muted (code blocks)", t.foreground, t.muted],
    ["muted-foreground on muted (secondary bands)", t["muted-foreground"], t.muted],
    ["secondary-foreground on secondary", t["secondary-foreground"], t.secondary],
    ["accent-foreground on accent", t["accent-foreground"], t.accent],
    ["primary-foreground on primary", t["primary-foreground"], t.primary],
    ["sidebar-foreground on sidebar", t["sidebar-foreground"], t.sidebar],
    [
      "sidebar-accent-foreground on sidebar-accent",
      t["sidebar-accent-foreground"],
      t["sidebar-accent"],
    ],
    [
      "muted-foreground on sidebar (section labels)",
      t["muted-foreground"],
      t.sidebar,
    ],
    ["destructive on background", t.destructive, bg],
  ];
}

/** Non-text UI pairs that must meet 3:1 (1.4.11). */
function uiPairs(theme, t) {
  const bg = t.background;
  return [
    ["border on background", t.border, bg],
    ["input on background", t.input, bg],
    ["sidebar-border on sidebar", t["sidebar-border"], t.sidebar],
    ["ring on background (focus)", t.ring, bg],
    ["diff-add marker on background", t["diff-add"], bg],
    ["diff-remove marker on background", t["diff-remove"], bg],
    ...["info", "tip", "important", "warning", "danger"].flatMap((type) => [
      [`callout-${type} border/icon on muted`, t[`callout-${type}`], t.muted],
      [`callout-${type} border/icon on background`, t[`callout-${type}`], bg],
    ]),
  ];
}

let failed = process.exitCode === 1;

for (const [name, tokens] of themes) {
  console.log(`\n${name.toUpperCase()} — text (7:1)`);
  for (const [label, fg, bg] of textPairs(name, tokens)) {
    if (!fg || !bg) {
      console.log(`? [${name}] ${label}: missing token`);
      failed = true;
      continue;
    }
    const r = ratio(fg, bg);
    const ok = r >= 7;
    if (!ok) failed = true;
    console.log(`${ok ? "✓" : "✗"} [${name}] ${label}: ${r.toFixed(2)}:1`);
  }

  console.log(`\n${name.toUpperCase()} — UI (3:1)`);
  for (const [label, fg, bg] of uiPairs(name, tokens)) {
    if (!fg || !bg) {
      console.log(`? [${name}] ${label}: missing token`);
      failed = true;
      continue;
    }
    const r = ratio(fg, bg);
    const ok = r >= 3;
    if (!ok) failed = true;
    console.log(`${ok ? "✓" : "✗"} [${name}] ${label}: ${r.toFixed(2)}:1`);
  }
}

console.log("\nCOMPOSITE — text on layered surfaces (7:1)");
for (const [name, tokens] of themes) {
  const page = tokens.background;
  const blends = [
    [
      "foreground on muted/40 over background (callout)",
      tokens.foreground,
      composite(page, tokens.muted, 0.4),
    ],
    [
      "foreground on muted/50 over background (hover)",
      tokens.foreground,
      composite(page, tokens.muted, 0.5),
    ],
    [
      "destructive on background (destructive buttons)",
      tokens.destructive,
      page,
    ],
    [
      "popover-foreground on popover (menus)",
      tokens["popover-foreground"],
      tokens.popover,
    ],
    [
      "foreground on outline button surface (background)",
      tokens.foreground,
      page,
    ],
    [
      "primary-foreground on primary/80 (button hover)",
      tokens["primary-foreground"],
      composite(tokens.primary, tokens["primary-foreground"], 0.2),
    ],
  ];

  for (const [label, fg, bg] of blends) {
    const fgColor = typeof fg === "string" ? parse(fg) : fg;
    const bgColor = typeof bg === "string" ? parse(bg) : bg;
    const r = wcagContrast(fgColor, bgColor);
    const ok = r >= 7;
    if (!ok) failed = true;
    console.log(`${ok ? "✓" : "✗"} [${name}] ${label}: ${r.toFixed(2)}:1`);
  }
}

/** One sample per common language, covering most token scopes. */
const CODE_SAMPLES = {
  ts: `// comment\nimport { x } from "y";\nexport async function f<T extends string>(a: T, b = 42): Promise<void> {\n  const re = /ab+c/g; let s = \`t \${a}\`;\n  if (a === null) throw new Error("x"); return undefined as any; }\nclass A implements B { private readonly z?: number; @dec m() {} }\nenum E { A = 1 }`,
  tsx: `export default function P({ a }: { a: string }) { return <div className="x" onClick={() => a}>{a}<Foo.Bar /></div>; }`,
  json: `{ "a": 1, "b": [true, null, "s"], "c": { "d": 1.5e3 } }`,
  bash: `#!/bin/bash\n# c\nexport A="b" && npm install -D foo $HOME | grep 'x' > out.txt\nif [ -f x ]; then echo "$(date)"; fi`,
  css: `@import "x"; .a:hover > #b::before { color: #fff; margin: 0 auto !important; --v: calc(1px + 2em); }`,
  html: `<!DOCTYPE html><html lang="en"><!-- c --><body class="a"><a href="#">x &amp;</a><script>var a=1</script></body></html>`,
  mdx: `---\ntitle: x\n---\n# H\n**b** _i_ \`c\` [l](u)\n- item\n> q\n<Callout type="tip">x</Callout>`,
  python: `@dec\ndef f(a: int = 1, *args, **kw) -> str:\n    """doc"""\n    return f"{a}" if a else None  # c`,
  go: `package main\nimport "fmt"\nfunc main() { x := []int{1}; fmt.Println(x, nil, true) }`,
  rust: `#[derive(Debug)]\nfn main() -> Result<(), Box<dyn Error>> { let v: Vec<u8> = vec![1]; println!("{}", 'c'); Ok(()) }`,
  yaml: `a: 1\nb:\n  - "s"\n  - true # c\nc: &anchor null`,
  diff: `--- a\n+++ b\n@@ -1 +1 @@\n-old\n+new`,
  sql: `SELECT a, COUNT(*) FROM t WHERE b = 'x' AND c > 1 -- c\nGROUP BY a;`,
};

console.log("\nCODE — syntax colors on code blocks (7:1)");
const highlighter = await createHighlighter({
  themes: [codeThemes.light, codeThemes.dark],
  langs: Object.keys(CODE_SAMPLES),
});
for (const [name, tokens] of themes) {
  const mode = name.endsWith("dark") ? "dark" : "light";
  // The code themes are tuned to paper's --muted; other presets are checked against them.
  if (name.startsWith("paper ")) {
    const expected = formatHex(parse(tokens.muted));
    if (expected !== CODE_BACKGROUNDS[mode]) {
      console.log(
        `✗ [${name}] CODE_BACKGROUNDS.${mode} is ${CODE_BACKGROUNDS[mode]} but --muted is ${expected} (lib/mdx/code-themes.ts)`
      );
      failed = true;
    }
  }
  const theme = codeThemes[mode].name;
  const colors = new Map();
  for (const [lang, code] of Object.entries(CODE_SAMPLES)) {
    for (const line of highlighter.codeToTokens(code, { lang, theme }).tokens) {
      for (const token of line) {
        if (token.content.trim() && token.color) colors.set(token.color.toLowerCase(), lang);
      }
    }
  }
  // Blocks sit on --muted; marked lines on --background.
  for (const [surface, bg] of [
    ["muted", tokens.muted],
    ["background", tokens.background],
  ]) {
    let worst = Infinity;
    let worstColor = "";
    for (const [color, lang] of colors) {
      const r = ratio(color, bg);
      if (r < worst) [worst, worstColor] = [r, `${color} (${lang})`];
    }
    const ok = worst >= 7;
    if (!ok) failed = true;
    console.log(
      `${ok ? "✓" : "✗"} [${name}] ${colors.size} token colors on ${surface}, lowest ${worst.toFixed(2)}:1 ${worstColor}`
    );
  }
}

console.log("\nIMAGES — social image colors match each preset (lib/themes.ts)");
for (const [name, tokens] of themes) {
  if (!name.endsWith(" light")) continue;
  const preset = name.slice(0, -" light".length);
  const want = THEME_IMAGE_COLORS[preset];
  const have = {
    background: formatHex(parse(tokens.background)),
    foreground: formatHex(parse(tokens.foreground)),
    muted: formatHex(parse(tokens["muted-foreground"])),
    border: formatHex(parse(tokens.border)),
  };
  const wrong = Object.keys(have).filter((key) => want?.[key] !== have[key]);
  if (wrong.length) failed = true;
  console.log(
    wrong.length
      ? `✗ [${preset}] THEME_IMAGE_COLORS.${preset} should be ${JSON.stringify(have)}`
      : `✓ [${preset}] image colors match`
  );
}

if (failed) {
  console.error("\nContrast verification failed for one or more theme pairs.");
  process.exit(1);
}

console.log(
  `\n✓ WCAG 2.1 Level AAA contrast: ${THEMES.join(", ")} presets, light and dark, passed all checked pairs.`
);
