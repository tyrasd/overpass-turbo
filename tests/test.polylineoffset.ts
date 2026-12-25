import * as L from "leaflet";
import {afterEach, beforeEach, describe, expect, it} from "vite-plus/test";

import "../js/leaflet.polylineoffset";

describe("leaflet.polylineoffset", () => {
  let map: L.Map;
  beforeEach(() => {
    const div = document.createElement("div");
    Object.defineProperties(div, {
      clientWidth: {value: 800},
      clientHeight: {value: 600}
    });
    map = new L.Map(div).setView([0, 0], 3);
  });
  afterEach(() => map.remove());

  const project = (
    latlngs: L.LatLngTuple[] | L.LatLngTuple[][],
    offset?: number
  ) => {
    const line = new L.Polyline(latlngs, {offset}).addTo(map);
    const res: L.Point[][] = [];
    line._projectLatlngs(line.getLatLngs(), res, new L.Bounds());
    return res.map((ring) => ring.map(({x, y}) => [x, y].map(Math.round)));
  };

  it("leaves lines without an offset alone", () => {
    expect(
      project([
        [0, -45],
        [0, 45]
      ])
    ).toEqual([
      [
        [144, 300],
        [656, 300]
      ]
    ]);
  });
  it("draws to the right of the line for a positive offset", () => {
    const [[a, b]] = project(
      [
        [0, -45],
        [0, 45]
      ],
      10
    );
    expect(a).toEqual([144, 310]);
    expect(b).toEqual([656, 310]);
  });
  it("supports multiple lines", () => {
    const res = project(
      [
        [
          [0, -45],
          [0, 0]
        ],
        [
          [0, 0],
          [0, 45]
        ]
      ],
      -10
    );
    expect(res).toHaveLength(2);
    expect(res.flat().map(([, y]) => y)).toEqual([290, 290, 290, 290]);
  });
});
