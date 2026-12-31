import {beforeEach, describe, expect, it, vi} from "vite-plus/test";

import sync from "../js/sync-with-osm";

// the user's preferences on osm.org
const server = vi.hoisted(() => ({preferences: ""}));

vi.mock("osm-auth", () => ({
  // called with `new`, hence not an arrow function
  osmAuth: function () {
    return {
      authenticated: () => true,
      options: () => ({apiUrl: ""}),
      fetch: async (_url: string, options: {method: string; body?: string}) => {
        if (options.method === "PUT") server.preferences = options.body;
        return new Response(server.preferences);
      }
    };
  }
}));

describe("queries synced with osm.org", () => {
  beforeEach(() => {
    server.preferences = "<osm><preferences></preferences></osm>";
  });

  it("keeps names containing an ampersand", async () => {
    await sync.save({name: "test", query: "first"});
    await sync.save({name: "test&asdf", query: "second"});

    expect(await sync.load()).toEqual([
      {name: "test", query: "first"},
      {name: "test&asdf", query: "second"}
    ]);
    await sync.delete("test&asdf");
    expect(await sync.load()).toEqual([{name: "test", query: "first"}]);
  });

  it("deletes only one of several queries with the same name", async () => {
    // names used to be cut off at an ampersand, which could leave duplicates
    server.preferences = `<osm><preferences>
      <preference k="overpass-ide_query-count" v="2"/>
      <preference k="overpass-ide_query_0_0" v="p=1&amp;n=test&amp;q=first"/>
      <preference k="overpass-ide_query_1_0" v="p=1&amp;n=test&amp;q=df"/>
    </preferences></osm>`;

    await sync.delete("test");
    expect(await sync.load()).toEqual([{name: "test", query: "first"}]);
    // e.g. already deleted in another tab
    await sync.delete("gone");
    expect(await sync.load()).toEqual([{name: "test", query: "first"}]);
  });

  // 255 characters is the longest value osm.org accepts for a preference
  it("does not truncate a query at the preference length limit", async () => {
    // "p=1&n=a&q=" takes up 10 characters
    const query = "x".repeat(246);
    await sync.save({name: "a", query});

    expect(await sync.load()).toEqual([{name: "a", query}]);
  });
});
