import { describe, expect, it } from "vitest";
import { createOramaSearch } from "./builtin";
import type { SearchIndex } from "./types";

const index = (pages: [href: string, title: string, intro: string][]): SearchIndex => ({
  version: 1,
  pages: pages.map(([href, title, intro]) => ({ href, title, intro, sections: [] })),
});

describe("search in other languages", () => {
  it("finds Chinese words inside text without spaces", async () => {
    const search = createOramaSearch(
      async () =>
        index([
          ["/zh/docs/install", "安装", "使用包管理器安装依赖项。"],
          ["/zh/docs/deploy", "部署", "把网站部署到服务器。"],
        ]),
      "zh"
    );
    const results = await search.query("安装");
    expect(results[0]?.pageUrl).toBe("/zh/docs/install");
    expect((await search.query("服务器")).map((r) => r.pageUrl)).toEqual(["/zh/docs/deploy"]);
  });

  it("finds Japanese text", async () => {
    const search = createOramaSearch(async () => index([["/ja/docs/setup", "セットアップ", "設定ファイルを編集します。"]]), "ja");
    expect((await search.query("設定")).map((r) => r.pageUrl)).toEqual(["/ja/docs/setup"]);
  });

  it("stems French words", async () => {
    const search = createOramaSearch(async () => index([["/fr/docs/deploy", "Déployer", "Déploiement des pages statiques."]]), "fr");
    expect((await search.query("page")).map((r) => r.pageUrl)).toEqual(["/fr/docs/deploy"]);
  });
});
