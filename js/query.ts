// query parser module
import {opaqueQL} from "./autorepair";
import type {QueryLang} from "./overpass";
import type {Shortcut} from "./shortcuts";

/** Whether the text at the given index of a query is commented out. */
function isCommentedOut(query: string, index: number, lang: QueryLang) {
  // (SQL is left alone, as the place lookups have no SQL form)
  if (lang == "SQL") return false;
  const parts = lang == "xml" ? /<!--[\s\S]*?-->/g : opaqueQL;
  for (const part of query.matchAll(parts)) {
    if (part.index > index) break;
    if (part.index + part[0].length > index)
      return /^(\/\/|\/\*|<!--)/.test(part[0]);
  }
  return false;
}

export default class parser {
  statements: Record<string, string>;
  async parse(
    query: string,
    shortcuts: Record<string, Shortcut>,
    lang: QueryLang = "OverpassQL",
    _found_statements?: Record<string, string>
  ): Promise<string> {
    // 1. get user defined constants
    const constants = {};
    const constant = /{{([A-Za-z0-9_]+)=(.+?)}}/;
    let c;
    while ((c = query.match(constant))) {
      const c_name = c[1];
      const c_val = c[2];
      constants[c_name] = c_val;
      // remove constant definitions
      query = query.replace(constant, "");
    }
    Object.assign(shortcuts, constants);
    // (replacements are functions, as `$&` and the like have a special meaning
    // in strings: `{{a=$&}}{{a}}` would be replaced by itself endlessly)
    // 2. replace overpass turbo this.statements, user-constants and shortcuts
    this.statements = {};
    if (_found_statements) this.statements = _found_statements;
    const statement = /{{([A-Za-z0-9_]+)(:([\s\S]*?))?}}/;
    let s;
    while ((s = query.match(statement))) {
      const s_name = s[1];
      const s_instr = s[3] || "";
      let s_replace = "";
      // save instructions for later
      if (this.statements[s_name] === undefined) this.statements[s_name] = "";
      this.statements[s_name] += s_instr;
      // if the statement is a shortcut, replace its content
      const shortcut = shortcuts[s_name];
      if (shortcut !== undefined) {
        // these shortcuts can also be functions, like {{date:-1day}}
        // (which are not run in comments, as a failing one stops the query)
        if (typeof shortcut !== "function") s_replace = shortcut;
        else if (!isCommentedOut(query, s.index, lang)) {
          const res = await shortcut(s_instr);
          const seed = Math.round(Math.random() * Math.pow(2, 22)); // todo: use some kind of checksum of s_instr if possible
          shortcuts[`__statement__${s_name}__${seed}`] = res;
          query = query.replace(
            s[0],
            () => `{{__statement__${s_name}__${seed}:${s_instr}}}`
          );
          // recursively call the parser with updated shortcuts
          return this.parse(query, shortcuts, lang, this.statements);
        }
      }
      // remove statement, but preserve number of newlines
      const lc = s_instr.split(/\r?\n|\r/).length;
      query = query.replace(s[0], () => s_replace + Array(lc).join("\n"));
    }
    // 3. remove remaining (e.g. unknown) mustache templates:
    let m;
    while ((m = query.match(/{{[\S\s]*?}}/gm))) {
      // count lines in template and replace mustache with same number of newlines
      const lc = m[0].split(/\r?\n|\r/).length;
      query = query.replace(m[0], Array(lc).join("\n"));
    }
    // return the query
    return query;
  }
  hasStatement(statement) {
    // eslint-disable-next-line no-prototype-builtins
    return this.statements.hasOwnProperty(statement);
  }
  getStatement(statement) {
    return this.statements[statement];
  }
}
