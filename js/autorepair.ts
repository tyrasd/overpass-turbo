// query autorepair module
import $ from "jquery";

import {Base64} from "./misc";
import type {QueryLang} from "./overpass";

/**
 * The parts of an OverpassQL query whose text must not be mistaken for a
 * statement: comments, string literals and overpass turbo shortcuts.
 */
const opaqueQL =
  /\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|{{[\s\S]*?}}/g;

/**
 * An OverpassQL output statement such as `.foo out body;`: the whitespace in
 * front of it, the name of its input set (if any), what separates the two
 * (whitespace and masked comments) and its parameters. Words which merely
 * contain "out", like the set `.routes`, and a set named `.out` are not matched.
 */
const outStatementQL =
  /(\n?[^\S\n]*)(?:\.([^\s.:;(){}]+)((?:\s|\/\*[^*]*\*\/)+))?(?<!\.)\bout\b([^:;"\]]*);/g;

/**
 * Repairs obvious mistakes in a query, such as a missing recurse statement or
 * an output format the OSM editors cannot consume.
 *
 * Each repair rewrites the query held by the instance, so several can be
 * applied in turn before reading the result back with {@link getQuery}.
 */
export default class Autorepair {
  /**
   * The comments of the original query (and the strings and shortcuts of an
   * OverpassQL one), keyed by the placeholder standing in for them, so that
   * their content is not itself repaired.
   */
  private readonly masked: Record<string, string> = {};

  /** Matches the masked parts, as well as the placeholders. */
  private readonly maskedParts: RegExp;

  constructor(
    private query: string,
    private readonly lng: QueryLang
  ) {
    this.maskedParts = lng == "xml" ? /<!--[\s\S]*?-->/g : opaqueQL;
    this.query = this.query.replace(this.maskedParts, (original) => {
      //todo: use some kind of checksum or hash maybe?
      const token = Base64.encode(Math.random().toString());
      let placeholder = `/*${token}*/`;
      if (lng == "xml") placeholder = `<!--${token}-->`;
      else if (/^["']/.test(original)) placeholder = `"${token}"`;
      else if (original.startsWith("{{")) placeholder = `{{${token}}}`;
      this.masked[placeholder] = original;
      return placeholder;
    });
  }

  /** The query, with the repairs applied and its masked parts restored. */
  getQuery(): string {
    this.query = this.query.replace(
      this.maskedParts,
      (part) => this.masked[part] ?? part
    );
    return this.query;
  }

  /**
   * Makes each output statement also output the elements it references.
   *
   * If the query was already repaired and still shows no data (e.g. a relation
   * whose members are all relations), recurse down fully instead.
   */
  recurse(): boolean {
    let q = this.query;
    const repeated = Object.values(this.masked).some((original) =>
      original.includes("added by auto repair")
    );
    if (this.lng == "xml") {
      const type = repeated ? "down-rel" : "down";
      // do some fancy mixture between regex magic and xml as html parsing :€
      const prints =
        q.match(/(\n?[^\S\n]*<print[\s\S]*?(\/>|<\/print>))/g) || [];
      for (let i = 0; i < prints.length; i++) {
        const ws = prints[i].match(/^\n?(\s*)/)[1]; // amount of whitespace in front of each print statement
        const from = $("print", $.parseXML(prints[i])).attr("from");
        let add1, add2, add3;
        if (from) {
          add1 = ` into="${from}"`;
          add2 = ` set="${from}"`;
          add3 = ` from="${from}"`;
        } else {
          add1 = "";
          add2 = "";
          add3 = "";
        }
        q = q.replace(
          prints[i],
          `\n${ws}<!-- added by auto repair -->\n${ws}<union${add1}>\n${ws}  <item${add2}/>\n${ws}  <recurse${add3} type="${type}"/>\n${ws}</union>\n${ws}<!-- end of auto repair --><autorepair>${i}</autorepair>`
        );
      }
      for (let i = 0; i < prints.length; i++)
        q = q.replace(`<autorepair>${i}</autorepair>`, prints[i]);
    } else {
      const recurse = repeated ? ">>" : ">";
      q = q.replace(outStatementQL, (out, ws, from) => {
        const add = from
          ? `(.${from};.${from} ${recurse};)->.${from};`
          : `(._;${recurse};);`;
        return `${ws}/*added by auto repair*/${ws}${add}${ws}/*end of auto repair*/${out}`;
      });
    }
    this.query = q;
    return true;
  }

  /** Rewrites the query to the output format the OSM editors can consume. */
  editors(): boolean {
    let q = this.query;
    if (this.lng == "xml") {
      // 1. fix <osm-script output=*
      const src = q.match(/<osm-script([^>]*)>/);
      if (src) {
        const output = $(
          "osm-script",
          $.parseXML(`${src[0]}</osm-script>`)
        ).attr("output");
        if (output && output != "xml") {
          const new_src = src[0].replace(output, "xml");
          q = q.replace(src[0], `${new_src}<!-- fixed by auto repair -->`);
        }
      }
      // 2. fix <print mode=*
      const prints = q.match(/(<print[\s\S]*?(\/>|<\/print>))/g) || [];
      for (const print_i of prints) {
        const print = $("print", $.parseXML(print_i)),
          mode = print.attr("mode"),
          geometry = print.attr("geometry");
        let add = "";
        let new_print;
        let repaired = false;
        if (mode !== "meta") {
          print.attr("mode", "meta");
          repaired = true;
        }
        if (geometry && geometry !== "skeleton") {
          print.attr("geometry", null);
          const out_set = print.attr("from");
          if (!out_set) {
            add = '<union><item/><recurse type="down"/></union>';
          } else {
            add = `<union into="${out_set}"><item set="${out_set}"/><recurse from="${out_set}" type="down"/></union>`;
          }
          repaired = true;
        }
        if (repaired) {
          new_print = add + new XMLSerializer().serializeToString(print[0]);
          new_print += "<!-- fixed by auto repair -->";
          q = q.replace(print_i, new_print);
        }
      }
    } else {
      // 1. fix [out:*]
      const out = q.match(/\[\s*out\s*:\s*([^\]\s]+)\s*\]\s*;?/);
      ///^\s*\[\s*out\s*:\s*([^\]\s]+)/);
      if (out && out[1] != "xml")
        q = q.replace(
          /(\[\s*out\s*:\s*)([^\]\s]+)(\s*\]\s*;?)/,
          "$1xml$3/*fixed by auto repair*/"
        );
      // 2. fix print statements: non meta output, overpass geometries
      q = q.replace(outStatementQL, (print, ws, from, separator, options) => {
        let new_options = options;
        let recurse = "";
        // non meta output
        if (
          options.match(/\s(body|skel|ids|tags|count)/) ||
          !options.match(/\s(meta)/)
        )
          new_options = ` meta${options.replace(/\s(body|skel|ids|tags|count|meta)/g, "")}`;
        // overpass geometry modes
        if (new_options.match(/\s(center|bb|geom)/)) {
          new_options = new_options.replace(/\s(center|bb|geom)/g, "");
          recurse = from ? `(.${from};.${from} >;)->.${from}; ` : "(._;>;); ";
        }
        if (new_options == options) return print;
        const set = from ? `.${from}${separator}` : "";
        return `${ws}${recurse}${set}out${new_options};/*fixed by auto repair*/`;
      });
    }
    this.query = q;
    return true;
  }

  /**
   * Whether a query already produces output the OSM editors can consume, and
   * so needs no repair by {@link editors}. The two belong together: this must
   * report exactly the problems that one fixes.
   *
   * It is static, and strips comments, strings and shortcuts rather than
   * masking them the way the constructor does, because it only inspects a query
   * — nothing is written back, so they just have to be kept from matching.
   */
  static isEditorCompatible(q: string, lng: QueryLang): boolean {
    if (lng == "xml") {
      q = q.replace(/{{.*?}}/g, ""); // ignore shortcuts
      try {
        const xml = $.parseXML(`<x>${q}</x>`);
        const output = $("osm-script", xml).attr("output");
        if (output !== undefined && output !== "xml") return false;
        const prints = $("print", xml).toArray();
        if (prints.some((p) => $(p).attr("mode") !== "meta")) return false;
        if (
          prints.some((p) =>
            $(p)
              .attr("geometry")
              .match(/(center|bounds|full)/)
          )
        )
          return false;
      } catch {} // ignore xml syntax errors ?!
      return true;
    }
    // ignore comments, strings and shortcuts
    q = q.replace(opaqueQL, (original) =>
      /^["']/.test(original) ? '""' : " "
    );
    const out = q.match(/\[\s*out\s*:\s*([^\]\s]+)\s*\]/);
    if (out && out[1] != "xml") return false;
    const prints = Array.from(
      q.matchAll(outStatementQL),
      ([, , , , options]) => options
    );
    if (
      prints.some(
        (p) => p.match(/\s(body|skel|ids|tags|count)/) || !p.match(/\s(meta)/)
      )
    )
      return false;
    return !prints.some((p) => p.match(/\s(center|bb|geom)/));
  }
}
