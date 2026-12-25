/**
 * A draggable and resizable rectangle to select an area of the map.
 *
 * Based on leaflet-locationfilter, ported to Leaflet 2 and reduced to what
 * overpass turbo uses, i.e. without its buttons, events and locking.
 *
 * @see https://github.com/kajic/leaflet-locationfilter
 *
 * The MIT License (MIT)
 *
 * Copyright (c) 2012 Robert Kajic
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
 * THE SOFTWARE.
 */
import * as L from "leaflet";

import "../css/locationfilter/locationfilter.css";

/** the corners in clockwise order */
const corners = ["nw", "ne", "se", "sw"] as const;

function cornersOf(bounds: L.LatLngBounds): L.LatLng[] {
  return [
    bounds.getNorthWest(),
    bounds.getNorthEast(),
    bounds.getSouthEast(),
    bounds.getSouthWest()
  ];
}

function createHandle(
  className: string,
  iconAnchor: L.PointTuple,
  iconSize: L.PointTuple
): L.Marker {
  return new L.Marker([0, 0], {
    icon: new L.DivIcon({
      className: `location-filter ${className}`,
      iconAnchor,
      iconSize
    }),
    draggable: true,
    keyboard: false
  });
}

export default class LocationFilter extends L.Layer {
  private bounds: L.LatLngBounds;
  private enabled = false;
  /** darkens the map to the north, east, south and west of the selection */
  private readonly mask = corners.map(
    () =>
      new L.Rectangle(new L.LatLngBounds([0, 0], [0, 0]), {
        stroke: false,
        fillColor: "black",
        fillOpacity: 0.3,
        interactive: false
      })
  );
  private readonly frame = new L.Rectangle(new L.LatLngBounds([0, 0], [0, 0]), {
    color: "white",
    weight: 1,
    opacity: 0.9,
    fill: false,
    interactive: false
  });
  /** in the order of `corners` */
  private readonly resizeHandles = corners.map((corner) =>
    createHandle(`resize-marker ${corner}`, [7, 6], [13, 12])
  );
  private readonly moveHandle = createHandle(
    "move-marker",
    [-10, -10],
    [13, 13]
  );
  private readonly layers = new L.LayerGroup([
    ...this.mask,
    this.frame,
    ...this.resizeHandles,
    this.moveHandle
  ]);

  constructor() {
    super();
    this.resizeHandles.forEach((handle, i) => {
      handle.on("drag", () => this.onResize(i));
      // the handles may have swapped their corners
      handle.on("dragend", () => this.draw());
    });
    this.moveHandle.on("drag", () => this.onMove());
  }

  override onAdd(): void {}

  override onRemove(): void {
    this.disable();
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  getBounds(): L.LatLngBounds {
    return this.bounds;
  }

  setBounds(bounds: L.LatLngBounds): void {
    this.bounds = bounds;
    if (this.enabled) this.draw();
  }

  /** shows the selection, which defaults to the visible part of the map */
  enable(): void {
    if (this.enabled) return;
    this.enabled = true;
    this.bounds ??= this._map.getBounds();
    this.draw();
    this._map.on("move", this.drawAreas, this);
    this.layers.addTo(this._map);

    // zoom out if the selection or its handles are not visible
    const [nw, , se] = cornersOf(this.bounds).map((corner) =>
      this._map.latLngToContainerPoint(corner)
    );
    const visible = new L.Bounds([0, 0], this._map.getSize());
    if (
      !visible.contains(new L.Bounds(nw.subtract([10, 10]), se.add([10, 10])))
    )
      this._map.fitBounds(this.bounds, {padding: [10, 10]});
  }

  disable(): void {
    if (!this.enabled) return;
    this.enabled = false;
    this._map.off("move", this.drawAreas, this);
    this.layers.remove();
  }

  /** drags a corner, whereas the opposite one stays where it is */
  private onResize(i: number): void {
    const {lat, lng} = this.resizeHandles[i].getLatLng();
    const opposite = this.resizeHandles[(i + 2) % 4].getLatLng();
    this.bounds = new L.LatLngBounds([lat, lng], opposite);
    // keep the handles attached to the adjacent corners
    this.resizeHandles[i ^ 1].setLatLng([lat, opposite.lng]);
    this.resizeHandles[3 - i].setLatLng([opposite.lat, lng]);
    this.moveHandle.setLatLng(this.bounds.getNorthWest());
    this.drawAreas();
  }

  private onMove(): void {
    const to = this.moveHandle.getLatLng();
    const from = this.bounds.getNorthWest();
    const [sw, ne] = [
      this.bounds.getSouthWest(),
      this.bounds.getNorthEast()
    ].map(
      ({lat, lng}) =>
        new L.LatLng(lat + to.lat - from.lat, lng + to.lng - from.lng)
    );
    this.bounds = new L.LatLngBounds(sw, ne);
    this.draw();
  }

  private draw(): void {
    cornersOf(this.bounds).forEach((corner, i) =>
      this.resizeHandles[i].setLatLng(corner)
    );
    this.moveHandle.setLatLng(this.bounds.getNorthWest());
    this.drawAreas();
  }

  private drawAreas(): void {
    // slightly exceed the visible part of the map
    const outer = this._map.getBounds().pad(0.1);
    const [nw, ne, se, sw] = cornersOf(this.bounds);
    const areas = [
      new L.LatLngBounds([nw.lat, outer.getWest()], outer.getNorthEast()),
      new L.LatLngBounds(se, [ne.lat, outer.getEast()]),
      new L.LatLngBounds(outer.getSouthWest(), [sw.lat, outer.getEast()]),
      new L.LatLngBounds([sw.lat, outer.getWest()], nw)
    ];
    areas.forEach((area, i) => this.mask[i].setBounds(area));
    this.frame.setBounds(this.bounds);
  }
}
