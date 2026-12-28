import {globSync, readFileSync} from "node:fs";

import {describe, expect, it} from "vite-plus/test";

import en from "../locales/en.json";

describe("i18n", () => {
  it("defines all strings used in the code", () => {
    const patterns = [
      /i18n\s*\.t\(\s*["'`]([\w.-]+)["'`]/g,
      /data-t="([^"$]+)"/g,
      // not passed directly
      /"(waiter\.\w+)"/g
    ];
    const used = new Set<string>();
    for (const file of [...globSync("js/**/*.ts"), "index.html", "map.html"]) {
      const code = readFileSync(file, "utf8");
      for (const pattern of patterns)
        for (const [, terms] of code.matchAll(pattern))
          for (const term of terms.split(";"))
            used.add(term.replace(/^\[.*\]/, ""));
    }
    expect(used.size).toBeGreaterThan(100);
    expect([...used].filter((key) => !(key in en))).toEqual([]);
  });
});
