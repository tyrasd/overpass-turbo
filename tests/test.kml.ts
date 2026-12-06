import tokml from "tokml";
import {describe, expect, it} from "vite-plus/test";

import {flattenProperties, stringifyNestedProperties} from "../js/ide";

describe("stringifyNestedProperties", () => {
  const properties = flattenProperties({
    type: "way",
    id: 1,
    tags: {highway: "trolleybus"},
    relations: [{role: "", rel: 123, reltags: {route: "trolleybus", ref: "1"}}],
    meta: {}
  });

  it("writes nested values as JSON", () => {
    const result = stringifyNestedProperties(properties);
    expect(result["@id"]).toBe("way/1");
    expect(result.highway).toBe("trolleybus");
    expect(JSON.parse(result["@relations"])).toEqual(properties["@relations"]);
  });

  it("does not export [object Object] to KML", () => {
    const kml = tokml({
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: stringifyNestedProperties(properties),
          geometry: {type: "Point", coordinates: [5.9, 52]}
        }
      ]
    });
    expect(kml).not.toContain("[object Object]");
    expect(kml).toContain("&quot;rel&quot;:123");
  });
});
