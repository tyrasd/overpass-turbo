// the query editor and the data viewer
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentLess,
  insertTab
} from "@codemirror/commands";
import {
  bracketMatching,
  HighlightStyle,
  indentOnInput,
  StreamLanguage,
  type StreamParser,
  syntaxHighlighting
} from "@codemirror/language";
import {clike} from "@codemirror/legacy-modes/mode/clike";
import {css} from "@codemirror/legacy-modes/mode/css";
import {json} from "@codemirror/legacy-modes/mode/javascript";
import {standardSQL} from "@codemirror/legacy-modes/mode/sql";
import {xml} from "@codemirror/legacy-modes/mode/xml";
import {highlightSelectionMatches, searchKeymap} from "@codemirror/search";
import {
  Compartment,
  EditorState,
  type Extension,
  StateEffect,
  StateField
} from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  drawSelection,
  EditorView,
  highlightSpecialChars,
  keymap,
  lineNumbers
} from "@codemirror/view";
import {Tag, tags} from "@lezer/highlight";

import {multiplex} from "./multiplex";
import type {QueryLang} from "./overpass";
import type {ResolvedTheme} from "./theme";
import {closeXmlTags} from "./xml-close-tag";

/** what the IDE needs from an editor, be it a rich or a plain one */
export interface Editor {
  getValue(): string;
  setValue(value: string): void;
  /** highlights a line, counting from 1 */
  markErrorLine(line: number): void;
  clearErrorLines(): void;
  /** sets the syntax highlighting, which is turned off for unknown languages */
  setLanguage(language: string): void;
  setTheme(theme: ResolvedTheme): void;
}

// == languages ==

const mustache = Tag.define();

/** adds the `{{shortcuts}}` of overpass turbo to a language */
function withMustache(parser: StreamParser<unknown>): StreamParser<unknown> {
  const delimiters = {close: "}}", delimiterToken: "mustache"};
  return {
    ...multiplex(parser, [
      {...delimiters, open: "{{style:", parser: css},
      {...delimiters, open: "{{"}
    ]),
    tokenTable: {...parser.tokenTable, mustache}
  };
}

const overpassQL = clike({
  name: "overpassQL",
  keywords: Object.fromEntries(
    (
      "out json xml custom popup timeout maxsize bbox" + // initial declarations
      " date diff adiff" + //attic declarations
      " foreach" + // block statements
      " relation rel way node is_in area around user uid user_touched uid_touched newer changed poly pivot nwr nw nr wr derived" + // queries
      " out meta body skel tags ids count qt asc" + // actions
      " center bb geom"
    ) // geometry types
      //+"r w n br bw" // recursors
      .split(" ")
      .map((keyword) => [keyword, true])
  )
});

export const queryLanguages = {
  OverpassQL: StreamLanguage.define(withMustache(overpassQL)),
  SQL: StreamLanguage.define(withMustache(standardSQL)),
  xml: StreamLanguage.define(withMustache(xml))
} satisfies Record<QueryLang, StreamLanguage<unknown>>;

const queryExtensions: Record<QueryLang, Extension> = {
  OverpassQL: [queryLanguages.OverpassQL, bracketMatching()],
  SQL: [queryLanguages.SQL, bracketMatching()],
  xml: [queryLanguages.xml, closeXmlTags]
};

/** keyed by `overpass.resultType` */
const resultExtensions: Record<string, Extension> = {
  javascript: StreamLanguage.define(json),
  xml: StreamLanguage.define(xml)
};

// == themes ==

const mustacheStyle = {tag: mustache, class: "cm-mustache"};

// the default theme of CodeMirror 5
const lightHighlighting = HighlightStyle.define([
  mustacheStyle,
  {tag: tags.keyword, color: "#708"},
  {tag: tags.atom, color: "#219"},
  {tag: tags.number, color: "#164"},
  {tag: tags.definition(tags.variableName), color: "#00f"},
  {tag: tags.special(tags.variableName), color: "#05a"},
  {tag: tags.typeName, color: "#085"},
  {tag: tags.comment, color: "#a50"},
  {tag: tags.string, color: "#a11"},
  {tag: tags.special(tags.string), color: "#f50"},
  {tag: [tags.meta, tags.modifier], color: "#555"},
  {tag: tags.standard(tags.variableName), color: "#30a"},
  {tag: tags.bracket, color: "#997"},
  {tag: [tags.tagName, tags.angleBracket], color: "#170"},
  {tag: tags.attributeName, color: "#00c"},
  {tag: tags.invalid, color: "#f00"}
]);

// https://www.nordtheme.com/
const darkHighlighting = HighlightStyle.define([
  mustacheStyle,
  {tag: [tags.keyword, tags.standard(tags.variableName)], color: "#81a1c1"},
  {tag: tags.bracket, color: "#81a1c1"},
  {tag: [tags.atom, tags.number], color: "#b48ead"},
  {tag: [tags.propertyName, tags.attributeName], color: "#8fbcbb"},
  {tag: tags.definition(tags.variableName), color: "#8fbcbb"},
  {tag: tags.comment, color: "#4c566a"},
  {tag: tags.string, color: "#a3be8c"},
  {tag: [tags.tagName, tags.angleBracket], color: "#bf616a"},
  {tag: tags.invalid, color: "#f8f8f0", backgroundColor: "#bf616a"}
]);

const themes: Record<ResolvedTheme, Extension> = {
  light: [
    EditorView.theme({
      "&": {color: "black"},
      ".cm-gutters": {backgroundColor: "#f7f7f7"}
    }),
    syntaxHighlighting(lightHighlighting)
  ],
  dark: [
    EditorView.darkTheme.of(true),
    EditorView.theme({"&": {color: "#d8dee9"}}, {dark: true}),
    syntaxHighlighting(darkHighlighting)
  ]
};

// let the editors blend into the surrounding panels
const baseTheme = EditorView.theme({
  "&": {height: "100%", backgroundColor: "var(--bulma-scheme-main)"},
  "&.cm-focused": {outline: "none"},
  ".cm-scroller": {lineHeight: "1.2em"},
  ".cm-content": {padding: "20px 0 12px"},
  ".cm-line": {padding: "0 12px 0 4px"},
  ".cm-gutters": {
    paddingLeft: "8px",
    color: "var(--bulma-text-weak)",
    backgroundColor: "var(--bulma-scheme-main)"
  }
});

// == error lines ==

const markError = StateEffect.define<number>();
const clearErrors = StateEffect.define<null>();
const errorLine = Decoration.line({class: "errorline"});

const errorLines = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(lines, transaction) {
    lines = lines.map(transaction.changes);
    for (const effect of transaction.effects) {
      if (effect.is(clearErrors)) lines = Decoration.none;
      else if (effect.is(markError)) {
        const {doc} = transaction.state;
        if (effect.value < 1 || effect.value > doc.lines) continue;
        const {from} = doc.line(effect.value);
        lines = lines.update({add: [errorLine.range(from)]});
      }
    }
    return lines;
  },
  provide: (field) => EditorView.decorations.from(field)
});

// == editors ==

class RichEditor implements Editor {
  readonly view: EditorView;
  private readonly languageConfig = new Compartment();
  private readonly themeConfig = new Compartment();
  private language: string;

  constructor(
    doc: string,
    private readonly languages: Record<string, Extension>,
    extensions: Extension
  ) {
    this.view = new EditorView({
      doc,
      extensions: [
        extensions,
        lineNumbers(),
        highlightSpecialChars(),
        drawSelection(),
        highlightSelectionMatches(),
        errorLines,
        this.languageConfig.of([]),
        this.themeConfig.of(themes.light),
        baseTheme
      ]
    });
  }
  getValue() {
    return this.view.state.doc.toString();
  }
  setValue(value: string) {
    this.view.dispatch({
      changes: {from: 0, to: this.view.state.doc.length, insert: value},
      selection: {anchor: 0},
      scrollIntoView: true
    });
  }
  markErrorLine(line: number) {
    this.view.dispatch({effects: markError.of(line)});
  }
  clearErrorLines() {
    this.view.dispatch({effects: clearErrors.of(null)});
  }
  setLanguage(language: string) {
    if (language === this.language) return;
    this.language = language;
    this.view.dispatch({
      effects: this.languageConfig.reconfigure(this.languages[language] ?? [])
    });
  }
  setTheme(theme: ResolvedTheme) {
    this.view.dispatch({effects: this.themeConfig.reconfigure(themes[theme])});
  }
}

// leave these to the keyboard shortcuts of the IDE: run query, open wizard
const editorKeymap = defaultKeymap.filter(
  ({key}) => key !== "Mod-Enter" && key !== "Mod-i"
);

/** replaces a textarea by an editor with syntax highlighting */
export function createQueryEditor(
  textarea: HTMLTextAreaElement,
  onChange: () => void
): Editor {
  const editor = new RichEditor(textarea.value, queryExtensions, [
    history(),
    indentOnInput(),
    EditorView.lineWrapping,
    keymap.of([
      {key: "Tab", run: insertTab, shift: indentLess},
      ...searchKeymap,
      ...historyKeymap,
      ...editorKeymap
    ]),
    EditorView.updateListener.of((update) => {
      if (update.docChanged) onChange();
    })
  ]);
  textarea.style.display = "none";
  textarea.after(editor.view.dom);
  return editor;
}

/** uses the textarea itself as editor */
export function createPlainEditor(
  textarea: HTMLTextAreaElement,
  onChange: () => void
): Editor {
  textarea.addEventListener("input", onChange);
  textarea.addEventListener("change", onChange);
  return {
    getValue: () => textarea.value,
    setValue(value) {
      textarea.value = value;
    },
    markErrorLine() {},
    clearErrorLines() {},
    setLanguage() {},
    setTheme() {}
  };
}

export function createDataViewer(parent: HTMLElement, value: string): Editor {
  const viewer = new RichEditor(value, resultExtensions, [
    EditorState.readOnly.of(true),
    bracketMatching(),
    keymap.of([...searchKeymap, ...editorKeymap])
  ]);
  parent.append(viewer.view.dom);
  return viewer;
}
