import {afterEach, beforeEach, describe, expect, it, vi} from "vite-plus/test";

import * as nominatim from "../js/nominatim";
import OsmNamesProvider from "../js/osmnames";

// the same place, as returned by either geocoder
const NOMINATIM_RESULT = {
  osm_type: "relation",
  osm_id: 62428,
  // south, north, west, east
  boundingbox: ["48.1082", "48.3254", "16.1826", "16.5775"],
  lat: "48.2083537",
  lon: "16.3725042",
  display_name: "Vienna, Austria"
};
const OSMNAMES_RESULT = {
  // west, south, east, north
  boundingbox: [16.1826, 48.1082, 16.5775, 48.3254],
  lat: 48.2083537,
  lon: 16.3725042,
  display_name: "Vienna, Austria"
};
const EXPECTED = {
  label: "Vienna, Austria",
  y: 48.2083537,
  x: 16.3725042,
  // south, west, north, east
  bounds: [
    [48.1082, 16.1826],
    [48.3254, 16.5775]
  ]
};

describe("geocoding", () => {
  const fetch = vi.fn();
  const respond = (data: unknown) =>
    fetch.mockImplementation(async () => Response.json(data));
  const requestedUrl = () => new URL(fetch.mock.calls[0][0]);

  beforeEach(() => {
    fetch.mockReset();
    vi.stubGlobal("fetch", fetch);
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe("nominatim", () => {
    it("normalizes results", async () => {
      respond([NOMINATIM_RESULT]);
      expect(await nominatim.getBest("Vienna")).toEqual({
        ...EXPECTED,
        raw: NOMINATIM_RESULT
      });
      const url = requestedUrl();
      expect(url.origin + url.pathname).toBe(
        "https://nominatim.openstreetmap.org/search"
      );
      expect(Object.fromEntries(url.searchParams)).toEqual({
        "X-Requested-With": "overpass-turbo",
        format: "json",
        q: "Vienna"
      });
    });
    it("caches searches", async () => {
      respond([NOMINATIM_RESULT]);
      await nominatim.get("Vienna, Austria");
      await nominatim.get("Vienna, Austria");
      expect(fetch).toHaveBeenCalledOnce();
    });
    it("retries failed searches", async () => {
      fetch.mockRejectedValue(new Error("nope"));
      await expect(nominatim.get("Nowhere")).rejects.toThrow();
      await expect(nominatim.get("Nowhere")).rejects.toThrow();
      expect(fetch).toHaveBeenCalledTimes(2);
    });
    it("rejects error responses", async () => {
      fetch.mockResolvedValue(new Response("<html>", {status: 429}));
      await expect(nominatim.get("Too many")).rejects.toThrow("429");
      fetch.mockResolvedValue(Response.json({error: "no"}, {status: 400}));
      await expect(nominatim.get("Bad")).rejects.toThrow();
    });
    it("applies the filter", async () => {
      respond([
        {...NOMINATIM_RESULT, osm_type: "node", osm_id: 17307406},
        NOMINATIM_RESULT
      ]);
      const result = await nominatim.getBest(
        "Vienna, node first",
        ({raw}) => raw.osm_type !== "node"
      );
      expect(result.raw.osm_id).to.equal(62428);
    });
    it("throws if there is no result", async () => {
      respond([]);
      await expect(nominatim.getBest("Atlantis")).rejects.toThrow(
        "No result found"
      );
    });
  });

  describe("osmnames", () => {
    const search = (query: string) => new OsmNamesProvider().search({query});

    it("normalizes results", async () => {
      respond({results: [OSMNAMES_RESULT]});
      expect(await search("Vienna/Wien?")).toEqual([
        {...EXPECTED, raw: OSMNAMES_RESULT}
      ]);
      const url = requestedUrl();
      expect(url.pathname).toBe("/q/Vienna%2FWien%3F.js");
      expect(url.searchParams.get("key")).toBeTruthy();
    });
    it("handles results without a bounding box", async () => {
      const {boundingbox: _, ...withoutBounds} = OSMNAMES_RESULT;
      respond({results: [withoutBounds]});
      expect((await search("Vienna"))[0].bounds).toBeNull();
    });
  });
});
