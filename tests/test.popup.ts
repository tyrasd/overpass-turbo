import {afterEach, describe, expect, it} from "vite-plus/test";

import i18n from "../js/i18n";
import {featurePopupContent} from "../js/popup";

describe("featurePopupContent", () => {
  it("", () => {
    const feature: GeoJSON.Feature = {
      type: "Feature",
      id: "node/270198479",
      properties: {
        type: "node",
        id: "270198479",
        tags: {
          amenity: "drinking_water",
          fountain: "roman_wolf",
          wikimedia_commons:
            "File:Roman Wolf Fountain, Villa Celimontana, Roma, Italia Sep 01, 2020 12-41-19 PM.jpeg"
        },
        relations: [],
        meta: {
          timestamp: "2022-10-03T09:17:16Z",
          version: "4",
          changeset: "126925539",
          user: "Friendly_Ghost",
          uid: "10875409"
        }
      },
      geometry: {
        type: "Point",
        coordinates: [12.4947844, 41.8837598]
      }
    };
    expect(featurePopupContent(feature)).toMatchSnapshot();
  });
  it("", () => {
    const feature: GeoJSON.Feature = {
      type: "Feature",
      id: "relation/1243821",
      properties: {
        type: "relation",
        id: "1243821",
        tags: {
          architect: "André and Jean Polak",
          "architect:wikidata": "Q2848896",
          building: "yes",
          "contact:email": "info@atomium.be",
          "contact:phone": "+32 2 475 47 75",
          "contact:website": "https://www.atomium.be/",
          engineer: "André Waterkeyn",
          "engineer:wikidata": "Q523346",
          height: "102",
          image:
            "https://images.mapillary.com/dWS3qotev3rzfk3zwkB0nu/thumb-2048.jpg",
          layer: "1",
          mapillary: "291574785922785",
          name: "Atomium",
          start_date: "1958",
          "toilets:wheelchair": "yes",
          tourism: "attraction",
          type: "multipolygon",
          wheelchair: "limited",
          wikidata: "Q180901",
          wikipedia: "fr:Atomium"
        },
        relations: [],
        meta: {},
        geometry: "center"
      },
      geometry: {
        type: "Point",
        coordinates: [4.3415237, 50.894924]
      }
    };
    expect(featurePopupContent(feature)).toMatchSnapshot();
  });
});

describe("featurePopupContent in another language", () => {
  afterEach(() => {
    i18n.td = {};
  });

  it("translates the headings", () => {
    i18n.td = {
      "popup.way": "Weg",
      "popup.tags": "Attribute",
      "popup.relations": "Relationen",
      "popup.metadata": "Metadaten",
      "popup.coordinates": "Koordinaten"
    };
    const popup = featurePopupContent({
      type: "Feature",
      properties: {
        type: "way",
        id: 1,
        tags: {highway: "path"},
        relations: [{rel: 2, reltags: {}}],
        meta: {version: "1"}
      },
      geometry: {type: "Point", coordinates: [0, 0]}
    });
    const div = document.createElement("div");
    div.innerHTML = popup;
    const headings = [...div.querySelectorAll(".t")].map((e) => e.textContent);
    expect(headings).toEqual(Object.values(i18n.td));
  });
});

describe("featurePopupContent with untrusted data", () => {
  function render(properties: object, coordinates: any = [0, 0]) {
    const div = document.createElement("div");
    div.innerHTML = featurePopupContent({
      type: "Feature",
      properties,
      geometry: {type: "Point", coordinates}
    });
    return div;
  }
  /** the links of a single tag, as [href, text] */
  function links(key: string, value: string) {
    const div = render({type: "node", id: 1, tags: {[key]: value}});
    const item = div.querySelector("li");
    expect(item.textContent).toBe(`${key} = ${value}`);
    return [...item.querySelectorAll("a")].map((a) => [
      a.getAttribute("href"),
      a.textContent
    ]);
  }
  const evil = `"'><img src=x onerror=alert(1)>`;

  it("escapes all values", () => {
    for (const type of ["node", "way", "relation", evil]) {
      const div = render(
        {
          type,
          id: evil,
          tags: {[evil]: evil, wikipedia: `en:${evil}`, wikidata: `Q1${evil}`},
          relations: [
            {rel: evil, role: evil, reltags: {type: evil, name: evil}}
          ],
          meta: {[evil]: evil, user: evil, changeset: evil}
        },
        [evil, evil]
      );
      expect(div.querySelector("img")).toBeNull();
      expect(div.innerHTML).toContain("&lt;img");
    }
  });
  it("sets the text direction of each key and value separately", () => {
    const div = document.createElement("div");
    div.innerHTML = featurePopupContent({
      type: "Feature",
      properties: {
        type: "node",
        id: 1,
        tags: {
          name: "רחוב 44;49",
          route_ref: "44;49א;66",
          website: "https://example.org/",
          empty: ""
        },
        meta: {user: "משתמש"}
      },
      geometry: {type: "Point", coordinates: [0, 0]}
    });
    const items = [...div.querySelectorAll("li")];
    expect(
      items.map((li) => {
        const key = li.querySelector('.tag-key[dir="auto"]');
        const value = li.querySelector('.tag-value[dir="auto"]');
        return [key?.textContent, value?.textContent];
      })
    ).toEqual([
      ["name", "רחוב 44;49"],
      ["route_ref", "44;49א;66"],
      ["website", "https://example.org/"],
      ["empty", ""],
      ["user", "משתמש"]
    ]);
    expect(div.querySelector(".tag-value a")?.getAttribute("href")).toBe(
      "https://example.org/"
    );
    expect(items[0].textContent).toBe("name = רחוב 44;49");
  });
  it("links repeated urls", () => {
    const url = "http://a.org/onclick=alert(1)//x";
    expect(links("note", `${url} ${url}`)).toEqual([
      [url, url],
      [url, url]
    ]);
  });
  it("does not link other protocols", () => {
    expect(links("website", "javascript:alert(1)")).toEqual([]);
    expect(links("website", "//example.com")).toEqual([
      ["//example.com", "//example.com"]
    ]);
    expect(links("website", "https://a.org/?a=1&b=2")).toEqual([
      ["https://a.org/?a=1&b=2", "https://a.org/?a=1&b=2"]
    ]);
  });
  it("links urls in wikipedia tags", () => {
    const url = "https://de.wikipedia.org/wiki/Wien";
    expect(links("wikipedia:de", url)).toEqual([[url, url]]);
    expect(links("wikipedia:de", "Wien#Bau stil")).toEqual([
      ["//de.wikipedia.org/wiki/Wien#Bau_stil", "Wien#Bau stil"]
    ]);
    expect(links("wikipedia:evil.org/", "Wien")).toEqual([]);
  });
});
