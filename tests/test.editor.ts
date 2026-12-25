import {ensureSyntaxTree, type StreamLanguage} from "@codemirror/language";
import {EditorState} from "@codemirror/state";
import {beforeEach, describe, expect, it, vi} from "vite-plus/test";

import {
  createDataViewer,
  createQueryEditor,
  type Editor,
  queryLanguages
} from "../js/editor";
import {tagToClose} from "../js/xml-close-tag";

/** the tokens of a text as [token name, text] */
function tokenize(language: StreamLanguage<unknown>, doc: string) {
  const state = EditorState.create({doc, extensions: language});
  const tokens: [string, string][] = [];
  ensureSyntaxTree(state, doc.length, 5000).iterate({
    enter: ({name, from, to, node}) => {
      if (!node.firstChild && name !== "Document")
        tokens.push([name, doc.slice(from, to)]);
    }
  });
  return tokens;
}

describe("editor.languages", () => {
  it("highlights shortcuts in OverpassQL", () => {
    const tokens = tokenize(
      queryLanguages.OverpassQL,
      'node[name="x"]({{bbox}}); // {{foo}}\nout;'
    );
    expect(tokens).toContainEqual(["keyword", "node"]);
    expect(tokens).toContainEqual(["string", '"x"']);
    expect(tokens.filter(([name]) => name === "mustache")).toEqual([
      ["mustache", "{{"],
      ["mustache", "}}"],
      ["mustache", "{{"],
      ["mustache", "}}"]
    ]);
    expect(tokens.map(([, text]) => text)).not.toContain("bbox");
    expect(tokens.at(-1)).toEqual(["keyword", "out"]);
  });

  it("highlights MapCSS across lines and returns to the outer language", () => {
    const tokens = tokenize(
      queryLanguages.OverpassQL,
      "{{style:\nnode {\n\n  color: red;\n}\n}}\nout;"
    );
    expect(tokens[0]).toEqual(["mustache", "{{style:"]);
    expect(tokens).toContainEqual(["propertyName", "color"]);
    // `node` is a selector there, not a keyword of OverpassQL
    expect(tokens).not.toContainEqual(["keyword", "node"]);
    expect(tokens.slice(-2)).toEqual([
      ["mustache", "}}"],
      ["keyword", "out"]
    ]);
  });

  it("highlights shortcuts in XML attributes and SQL", () => {
    const xml = tokenize(
      queryLanguages.xml,
      '<bbox-query s="{{south}}"/><print/>'
    );
    expect(xml).toContainEqual(["mustache", "{{"]);
    expect(xml.at(-2)).toEqual(["tagName", "print"]);
    const sql = tokenize(
      queryLanguages.SQL,
      "{{data:sql}}\nSELECT 1 -- {{bbox}}"
    );
    expect(sql).toContainEqual(["keyword", "SELECT"]);
    expect(sql.filter(([name]) => name === "mustache")).toHaveLength(4);
  });
});

describe("editor.tagToClose", () => {
  it.each([
    ["<union", ">", "", "union"],
    ['<query type="node"', ">", "", "query"],
    ["<union><query", ">", "</union>", "query"],
    ["<union><union", ">", "</union>", "union"],
    ["<union><item/><", "/", "", "union"],
    ["<a><b></b><", "/", "", "a"]
  ])("completes %s%s", (before, typed, after, name) => {
    expect(tagToClose(before, typed, after)).toBe(name);
  });

  it.each([
    ["<print/", ">", ""],
    ["</union", ">", ""],
    ["<union", ">", "\n</union>"],
    ["<!-- <union", ">", ""],
    ["<!-- <a><", "/", ""],
    ["{{style: node", ">", ""],
    ['<has-kv v="a', ">", ""],
    ["<", "/", ""],
    ["<a><", "/", "</a>"],
    ["<print", "/", ""]
  ])("does not complete %s%s", (before, typed, after) => {
    expect(tagToClose(before, typed, after)).toBeUndefined();
  });
});

describe("editor", () => {
  let editor: Editor;
  const onChange = vi.fn();

  beforeEach(() => {
    document.body.innerHTML = "<textarea></textarea>";
    const textarea = document.querySelector("textarea");
    textarea.value = "node;\nout;";
    onChange.mockReset();
    editor = createQueryEditor(textarea, onChange);
  });

  it("gets and sets its value", () => {
    expect(editor.getValue()).toBe("node;\nout;");
    editor.setValue("way;\n");
    expect(editor.getValue()).toBe("way;\n");
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("only reports changes of the text", () => {
    editor.setLanguage("OverpassQL");
    editor.setTheme("dark");
    editor.markErrorLine(1);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("marks error lines", () => {
    const errors = () =>
      [...document.querySelectorAll(".errorline")].map((e) => e.textContent);
    editor.markErrorLine(2);
    editor.markErrorLine(99);
    expect(errors()).toEqual(["out;"]);
    editor.clearErrorLines();
    expect(errors()).toEqual([]);
  });

  it("shows results of any type", () => {
    const viewer = createDataViewer(document.body, "");
    for (const type of ["xml", "javascript", "error"]) {
      viewer.setLanguage(type);
      viewer.setValue("{}");
      expect(viewer.getValue()).toBe("{}");
    }
  });
});
