import {afterEach, describe, expect, it} from "vite-plus/test";

import settings from "../js/settings";

describe("settings upgrade", () => {
  afterEach(() => localStorage.clear());

  it("unescapes the names of saved queries", () => {
    const query = (overpass: string, type = "saved_query") => ({
      overpass,
      type
    });
    settings.saves = {
      "a &amp; &quot;b&quot;": query("1"),
      "&amp;lt;": query("2"),
      "x &gt; y": query("3"),
      "x > y": query("4"),
      "Example &amp;": query("5", "example")
    };
    settings.upgrade_callbacks[41](settings);
    expect(settings.saves).toEqual({
      'a & "b"': query("1"),
      "&lt;": query("2"),
      "x &gt; y": query("3"),
      "x > y": query("4"),
      "Example &amp;": query("5", "example")
    });
  });
});
