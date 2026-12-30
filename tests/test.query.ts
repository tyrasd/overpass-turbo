import * as L from "leaflet";
import {afterEach, beforeEach, describe, expect, it, vi} from "vite-plus/test";

import configs from "../js/configs";
import ide from "../js/ide";
import settings from "../js/settings";

describe("ide.query", () => {
  let orig_codeEditor, orig_map;
  beforeEach(() => {
    orig_codeEditor = ide.codeEditor;
    ide.codeEditor = {} as typeof ide.codeEditor;
    orig_map = ide.map;
    ide.map = {
      bboxfilter: {
        isEnabled() {
          return false;
        }
      },
      getBounds() {
        return new L.LatLngBounds([1, 2], [3, 4]);
      },
      getCenter() {
        return new L.LatLng([5, 6]);
      }
    } as typeof ide.map;
  });
  afterEach(() => {
    ide.map = orig_map;
    ide.codeEditor = orig_codeEditor;
    vi.restoreAllMocks();
  });

  // expand {{parameters}} in ql query
  it("expand {{parameters}} in ql query", async () => {
    vi.spyOn(ide, "setQuery").mockImplementation(() => {});
    const examples = [
      {
        // simple expansion
        inp: "{{parameter=foo}};{{parameter}}",
        outp: ";foo"
      },
      {
        // simple non-expansion
        inp: "{{parameter1=foo}};{{parameter2}}",
        outp: ";"
      },
      {
        // multiple expansion
        inp: "{{parameter=foo}};{{parameter}}{{parameter}}",
        outp: ";foofoo"
      },
      {
        // replacement patterns are no special characters
        inp: "{{parameter=$&$'$$}};{{parameter}}",
        outp: ";$&$'$$"
      }
    ];
    for (const example of examples) {
      ide.codeEditor.getValue = () => example.inp;
      await expect(ide.getQuery()).resolves.toBe(example.outp);
    }
  });
  // expand {{parameters}} in xml query
  it("expand {{parameters}} in xml", async () => {
    vi.spyOn(ide, "setQuery").mockImplementation(() => {});
    const examples = [
      {
        // simple expansion
        inp: "{{parameter=foo}}<xml>{{parameter}}</xml>",
        outp: "<xml>foo</xml>"
      },
      {
        // simple non-expansion
        inp: "{{parameter1=foo}}<xml>{{parameter2}}</xml>",
        outp: "<xml></xml>"
      },
      {
        // multiple expansion
        inp: "{{parameter=foo}}<xml>{{parameter}}{{parameter}}</xml>",
        outp: "<xml>foofoo</xml>"
      }
    ];
    for (const example of examples) {
      ide.codeEditor.getValue = () => example.inp;
      await expect(ide.getQuery()).resolves.toBe(example.outp);
    }
  });
  // expand {{bbox}}
  it("expand {{bbox}}", async () => {
    vi.spyOn(ide, "setQuery").mockImplementation(() => {});
    const examples = [
      {
        // ql query
        inp: "({{bbox}})",
        outp: "(1.0000000,2.0000000,3.0000000,4.0000000)"
      },
      {
        // xml query
        inp: "<bbox-query {{bbox}}/>",
        outp:
          '<bbox-query s="1.0000000" w="2.0000000" ' +
          'n="3.0000000" e="4.0000000"/>'
      },
      {
        // xml query global bbox
        inp: '<osm-script bbox="{{bbox}}"/>',
        outp: '<osm-script bbox="1.0000000,2.0000000,3.0000000,4.0000000"/>'
      }
    ];
    for (const example of examples) {
      ide.codeEditor.getValue = () => example.inp;
      await expect(ide.getQuery()).resolves.toBe(example.outp);
    }
  });
  // expand {{wsen}}
  it("expand {{wsen}}", async () => {
    vi.spyOn(ide, "setQuery").mockImplementation(() => {});
    // same bbox as {{bbox}}, but in west,south,east,north order
    ide.codeEditor.getValue = () => "({{wsen}})";
    await expect(ide.getQuery()).resolves.toBe(
      "(2.0000000,1.0000000,4.0000000,3.0000000)"
    );
  });
  // expand {{center}}
  it("expand {{center}}", async () => {
    vi.spyOn(ide, "setQuery").mockImplementation(() => {});
    const examples = [
      {
        // ql query
        inp: "({{center}})",
        outp: "(5.0000000,6.0000000)"
      },
      {
        // xml query
        inp: "<around {{center}}/>",
        outp: '<around lat="5.0000000" lon="6.0000000"/>'
      }
    ];
    for (const example of examples) {
      ide.codeEditor.getValue = () => example.inp;
      await expect(ide.getQuery()).resolves.toBe(example.outp);
    }
  });
  // shortcuts which are functions, like {{geocodeArea:…}}
  it.each([
    // not run in comments
    ["// {{area:bad}}->.a;\n{{area:ok}}->.a;", "// ->.a;\narea(1)->.a;"],
    ["{{area:ok}};\n/*\n{{area:bad}}\n{{area:bad}} */", "area(1);\n/*\n\n */"],
    ["// don't\n{{area:ok}}; // {{area:bad}}", "// don't\narea(1); // "],
    [
      "{{style:\n}}<a>don't</a>//{{area:ok}}<!-- don't {{area:bad}} -->",
      "\n<a>don't</a>//area(1)<!-- don't  -->"
    ],
    // run behind anything which only looks like a comment
    [
      `nwr[a="\\"//"][b='/*']({{area:ok}});/**/`,
      `nwr[a="\\"//"][b='/*'](area(1));/**/`
    ],
    [
      "{{data:overpass,server=https://a.example/}}{{//b=1}}{{area:ok}};",
      "area(1);"
    ],
    // not checked in SQL
    ["{{data:sql}}-- don't\n'//', {{area:ok}}", "-- don't\n'//', area(1)"],
    // constants and plain values are replaced everywhere
    ["// {{a=1}}{{b}}\n{{a}}", "// 2\n1"]
  ])("expand %j to %j", async (inp, outp) => {
    const area = async (name: string) => {
      if (name !== "ok") throw new Error(name);
      return "area(1)";
    };
    ide.codeEditor.getValue = () => inp;
    await ide.getQuery({}); // the editor does this too, it sets the language
    await expect(ide.getQuery({area, b: "2"})).resolves.toBe(outp);
  });
  // {{data:…,server=…}}
  it("only accepts http(s) servers", async () => {
    const setServer = async (server: string) => {
      ide.codeEditor.getValue = () => `{{data:overpass,server=${server}}}`;
      await ide.getQuery();
      return ide.getServer();
    };
    settings.server = "https://default.example/api/";
    for (const server of [
      "https://example.com/api/",
      "http://localhost/api/",
      "//example.com/api/",
      "/api/"
    ])
      expect(await setServer(server)).toBe(server);
    for (const server of [
      "javascript:alert(1)//",
      " JavaScript:alert(1)//",
      "java\tscript:alert(1)//",
      "data:text/html,x"
    ])
      expect(await setServer(server)).toBe(settings.server);
    settings.server = "javascript:alert(1)//";
    expect(await setServer("javascript:alert(2)//")).toBe(
      configs.defaultServer
    );
  });
});
