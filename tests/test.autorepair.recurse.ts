import {afterEach, describe, expect, it, vi} from "vite-plus/test";

import ide from "../js/ide";

describe("ide.autorepair.recurse", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });
  // autocomplete missing recurse statements: xml query
  it("autocomplete xml query", () => {
    const examples = [
      {
        // trivial case
        inp: "<print/>",
        outp: '\n<!-- added by auto repair -->\n<union>\n  <item/>\n  <recurse type="down"/>\n</union>\n<!-- end of auto repair --><print/>'
      },
      {
        // special characters stay escaped
        inp: '<print from="a&amp;&quot;b"/>',
        outp: '\n<!-- added by auto repair -->\n<union into="a&amp;&quot;b">\n  <item set="a&amp;&quot;b"/>\n  <recurse from="a&amp;&quot;b" type="down"/>\n</union>\n<!-- end of auto repair --><print from="a&amp;&quot;b"/>'
      },
      {
        // simple real life example
        inp: '<osm-script output="json">\n  <query type="way">\n    <has-kv k="name"/>\n    <bbox-query {{bbox}}/>\n  </query>\n  <print mode="body" order="quadtile"/>\n</osm-script>',
        outp: '<osm-script output="json">\n  <query type="way">\n    <has-kv k="name"/>\n    <bbox-query {{bbox}}/>\n  </query>\n  <!-- added by auto repair -->\n  <union>\n    <item/>\n    <recurse type="down"/>\n  </union>\n  <!-- end of auto repair -->\n  <print mode="body" order="quadtile"/>\n</osm-script>'
      },
      {
        // complex example with multiple prints and named input sets
        inp: '<query type="way" into="foo">\n  <has-kv k="amenity"/>\n  <bbox-query {{bbox}}/>\n</query>\n<query type="way" into="bar">\n  <has-kv k="building"/>\n  <bbox-query {{bbox}}/>\n</query>\n<print from="foo"/>\n<print from="bar" mode="meta"/>',
        outp: '<query type="way" into="foo">\n  <has-kv k="amenity"/>\n  <bbox-query {{bbox}}/>\n</query>\n<query type="way" into="bar">\n  <has-kv k="building"/>\n  <bbox-query {{bbox}}/>\n</query>\n<!-- added by auto repair -->\n<union into="foo">\n  <item set="foo"/>\n  <recurse from="foo" type="down"/>\n</union>\n<!-- end of auto repair -->\n<print from="foo"/>\n<!-- added by auto repair -->\n<union into="bar">\n  <item set="bar"/>\n  <recurse from="bar" type="down"/>\n</union>\n<!-- end of auto repair -->\n<print from="bar" mode="meta"/>'
      }
    ];
    vi.spyOn(ide, "getQueryLang").mockImplementation(() => "xml");
    for (const example of examples) {
      const setQuery = vi.spyOn(ide, "setQuery").mockImplementation(() => {});
      vi.spyOn(ide, "getRawQuery").mockImplementation(() => example.inp);
      ide.repairQuery("no visible data");
      expect(setQuery).toHaveBeenCalledWith(example.outp);
    }
  });

  // autocomplete missing recurse statements: OverpassQL query
  it("autocomplete OverpassQL query", () => {
    const examples = [
      {
        // trivial case
        inp: "out;",
        outp: "/*added by auto repair*/(._;>;);/*end of auto repair*/out;"
      },
      {
        // simple real life example
        inp: '/*This is the drinking water example in OverpassQL.*/\n(\n  way["name"]({{bbox}})\n);\nout;',
        outp: '/*This is the drinking water example in OverpassQL.*/\n(\n  way["name"]({{bbox}})\n);\n/*added by auto repair*/\n(._;>;);\n/*end of auto repair*/\nout;'
      },
      {
        // simple query with coordinates
        inp: '(way["name"](50.75267740365953,7.085511088371277,50.755728421888925,7.0877212285995475));out;',
        outp: '(way["name"](50.75267740365953,7.085511088371277,50.755728421888925,7.0877212285995475));/*added by auto repair*/(._;>;);/*end of auto repair*/out;'
      },
      {
        // complex example with multiple prints and named input sets
        inp: 'way\n  ["amenity"]\n  ({{bbox}})\n->.foo;\nway\n  ["building"]\n  ({{bbox}})\n->.bar;\n.foo out;\n.bar out meta;',
        outp: 'way\n  ["amenity"]\n  ({{bbox}})\n->.foo;\nway\n  ["building"]\n  ({{bbox}})\n->.bar;\n/*added by auto repair*/\n(.foo;.foo >;)->.foo;\n/*end of auto repair*/\n.foo out;\n/*added by auto repair*/\n(.bar;.bar >;)->.bar;\n/*end of auto repair*/\n.bar out meta;'
      },
      {
        // example with the term "...out..." in string parameters
        inp: 'way({{bbox}})[junction=roundabout][name!="out"];out;',
        outp: 'way({{bbox}})[junction=roundabout][name!="out"];/*added by auto repair*/(._;>;);/*end of auto repair*/out;'
      },
      {
        // set names containing "out"
        inp: "rel[route=bus]({{bbox}})->.routes;\nway(r.routes);\nout;",
        outp: "rel[route=bus]({{bbox}})->.routes;\nway(r.routes);\n/*added by auto repair*/\n(._;>;);\n/*end of auto repair*/\nout;"
      },
      {
        // set named "out"
        inp: "way({{bbox}})->.out;\n.out out;",
        outp: "way({{bbox}})->.out;\n/*added by auto repair*/\n(.out;.out >;)->.out;\n/*end of auto repair*/\n.out out;"
      },
      {
        // shortcut containing "out"
        inp: "{{geocodeArea:South Africa}}->.searchArea;\nway[highway=motorway](area.searchArea);\nout;",
        outp: "{{geocodeArea:South Africa}}->.searchArea;\nway[highway=motorway](area.searchArea);\n/*added by auto repair*/\n(._;>;);\n/*end of auto repair*/\nout;"
      },
      {
        // output statement in a loop over a named set
        inp: "foreach.a(\n  out;\n);",
        outp: "foreach.a(\n  /*added by auto repair*/\n  (._;>;);\n  /*end of auto repair*/\n  out;\n);"
      },
      {
        // comment between the input set and the output statement
        inp: ".foo /* bar */ out;",
        outp: "/*added by auto repair*/(.foo;.foo >;)->.foo;/*end of auto repair*/.foo /* bar */ out;"
      },
      {
        // strings which look like a comment, or like a replacement pattern
        inp: "way[website~'^https://example.com/$']({{bbox}});out;",
        outp: "way[website~'^https://example.com/$']({{bbox}});/*added by auto repair*/(._;>;);/*end of auto repair*/out;"
      }
    ];
    vi.spyOn(ide, "getQueryLang").mockImplementation(() => "OverpassQL");
    for (const example of examples) {
      const setQuery = vi.spyOn(ide, "setQuery").mockImplementation(() => {});
      vi.spyOn(ide, "getRawQuery").mockImplementation(() => example.inp);
      ide.repairQuery("no visible data");
      expect(setQuery).toHaveBeenCalledWith(example.outp);
    }
  });

  // recurse down fully if the query was already repaired (#842)
  it("recurse fully when repairing again", () => {
    const examples = [
      {
        lang: "OverpassQL" as const,
        inp: "relation(id:8956491);\n/*added by auto repair*/\n(._;>;);\n/*end of auto repair*/\nout;",
        outp: "relation(id:8956491);\n/*added by auto repair*/\n(._;>;);\n/*end of auto repair*/\n/*added by auto repair*/\n(._;>>;);\n/*end of auto repair*/\nout;"
      },
      {
        lang: "OverpassQL" as const,
        inp: "relation(id:8956491)->.foo;\n/*added by auto repair*/\n(.foo;.foo >;)->.foo;\n/*end of auto repair*/\n.foo out;",
        outp: "relation(id:8956491)->.foo;\n/*added by auto repair*/\n(.foo;.foo >;)->.foo;\n/*end of auto repair*/\n/*added by auto repair*/\n(.foo;.foo >>;)->.foo;\n/*end of auto repair*/\n.foo out;"
      },
      {
        lang: "xml" as const,
        inp: '<!-- added by auto repair -->\n<union>\n  <item/>\n  <recurse type="down"/>\n</union>\n<!-- end of auto repair -->\n<print/>',
        outp: '<!-- added by auto repair -->\n<union>\n  <item/>\n  <recurse type="down"/>\n</union>\n<!-- end of auto repair -->\n<!-- added by auto repair -->\n<union>\n  <item/>\n  <recurse type="down-rel"/>\n</union>\n<!-- end of auto repair -->\n<print/>'
      }
    ];
    for (const example of examples) {
      vi.spyOn(ide, "getQueryLang").mockImplementation(() => example.lang);
      const setQuery = vi.spyOn(ide, "setQuery").mockImplementation(() => {});
      vi.spyOn(ide, "getRawQuery").mockImplementation(() => example.inp);
      ide.repairQuery("no visible data");
      expect(setQuery).toHaveBeenCalledWith(example.outp);
    }
  });

  // do not autocomplete in comments (xml query)
  it("do not autocomplete in comments (xml query)", () => {
    const examples = [
      {
        inp: "<!--<print/>-->",
        outp: "<!--<print/>-->"
      }
    ];
    vi.spyOn(ide, "getQueryLang").mockImplementation(() => "xml");
    for (const example of examples) {
      const setQuery = vi.spyOn(ide, "setQuery").mockImplementation(() => {});
      vi.spyOn(ide, "getRawQuery").mockImplementation(() => example.inp);
      ide.repairQuery("no visible data");
      expect(setQuery).toHaveBeenCalledWith(example.outp);
    }
  });

  // do not autocomplete in comments (OverpassQL query)
  it("do not autocomplete in comments (OverpassQL query)", () => {
    const examples = [
      {
        // multiline comments
        inp: "/*out;*/",
        outp: "/*out;*/"
      },
      {
        // single line comments
        inp: "//out;\n",
        outp: "//out;\n"
      }
    ];
    vi.spyOn(ide, "getQueryLang").mockImplementation(() => "xml");
    for (const example of examples) {
      const setQuery = vi.spyOn(ide, "setQuery").mockImplementation(() => {});
      vi.spyOn(ide, "getRawQuery").mockImplementation(() => example.inp);
      ide.repairQuery("no visible data");
      expect(setQuery).toHaveBeenCalledWith(example.outp);
    }
  });
});
