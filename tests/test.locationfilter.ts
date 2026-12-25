import * as L from "leaflet";
import {afterEach, beforeEach, describe, expect, it} from "vite-plus/test";

import LocationFilter from "../js/leaflet.locationfilter";

describe("leaflet.locationfilter", () => {
  let map: L.Map;
  let filter: LocationFilter;
  const bounds = new L.LatLngBounds([-10, -20], [10, 20]);

  beforeEach(() => {
    const div = document.createElement("div");
    Object.defineProperties(div, {
      clientWidth: {value: 800},
      clientHeight: {value: 600}
    });
    document.body.append(div);
    map = new L.Map(div, {zoomAnimation: false}).setView([0, 0], 3);
    filter = new LocationFilter().addTo(map);
  });
  afterEach(() => {
    const div = map.getContainer();
    map.remove();
    div.remove();
  });

  const handles = () => {
    const res: Record<string, L.Marker> = {};
    map.eachLayer((layer) => {
      if (!(layer instanceof L.Marker)) return;
      const className = (layer.options.icon as L.DivIcon).options.className;
      res[(className as string).split(" ").pop()] = layer;
    });
    return res;
  };
  const drag = (handle: L.Marker, latlng: L.LatLngTuple) => {
    handle.setLatLng(latlng);
    handle.fire("drag");
    handle.fire("dragend");
  };

  it("is disabled initially", () => {
    expect(filter.isEnabled()).toBe(false);
    expect(handles()).toEqual({});
  });
  it("selects the visible area by default", () => {
    const visible = map.getBounds();
    filter.enable();
    expect(filter.isEnabled()).toBe(true);
    expect(filter.getBounds().equals(visible)).toBe(true);
  });
  it("shows and hides its handles", () => {
    filter.setBounds(bounds);
    expect(handles()).toEqual({});
    filter.enable();
    const {nw, ne, se, sw, "move-marker": move} = handles();
    expect(nw.getLatLng().equals([10, -20])).toBe(true);
    expect(ne.getLatLng().equals([10, 20])).toBe(true);
    expect(se.getLatLng().equals([-10, 20])).toBe(true);
    expect(sw.getLatLng().equals([-10, -20])).toBe(true);
    expect(move.getLatLng().equals([10, -20])).toBe(true);
    filter.disable();
    expect(filter.isEnabled()).toBe(false);
    expect(handles()).toEqual({});
    expect(filter.getBounds().equals(bounds)).toBe(true);
  });
  it("resizes", () => {
    filter.setBounds(bounds);
    filter.enable();
    const {ne, nw, se} = handles();
    drag(ne, [15, 25]);
    expect(filter.getBounds().toBBoxString()).toBe("-20,-10,25,15");
    expect(nw.getLatLng().equals([15, -20])).toBe(true);
    expect(se.getLatLng().equals([-10, 25])).toBe(true);
  });
  it("resizes across the opposite corner", () => {
    filter.setBounds(bounds);
    filter.enable();
    const {ne, sw} = handles();
    drag(ne, [-15, -25]);
    expect(filter.getBounds().toBBoxString()).toBe("-25,-15,-20,-10");
    expect(ne.getLatLng().equals([-10, -20])).toBe(true);
    expect(sw.getLatLng().equals([-15, -25])).toBe(true);
  });
  it("moves", () => {
    filter.setBounds(bounds);
    filter.enable();
    drag(handles()["move-marker"], [15, -10]);
    expect(filter.getBounds().toBBoxString()).toBe("-10,-5,30,15");
  });
  it("zooms to a selection out of view", () => {
    filter.setBounds(new L.LatLngBounds([50, 100], [52, 102]));
    filter.enable();
    expect(map.getBounds().contains(filter.getBounds())).toBe(true);
  });
  it("is disabled when removed from the map", () => {
    filter.enable();
    filter.remove();
    expect(filter.isEnabled()).toBe(false);
    expect(handles()).toEqual({});
  });
});
