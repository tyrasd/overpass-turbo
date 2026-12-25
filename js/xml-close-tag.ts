import {getIndentUnit} from "@codemirror/language";
import {EditorView} from "@codemirror/view";

/** the elements whose content goes onto a line of its own */
const blockTags = ["osm-script", "query", "union", "foreach", "difference"];

interface Scan {
  /** the names of the elements which are not closed within the text */
  open: string[];
  /** the names of the closing tags without an opening tag within the text */
  unmatched: string[];
  /** whether the text ends with an opening tag */
  endsWithOpeningTag: boolean;
  /** whether the text ends within a comment or a `{{shortcut}}` */
  endsWithinIgnored: boolean;
}

function scanTags(xml: string): Scan {
  const result: Scan = {
    open: [],
    unmatched: [],
    endsWithOpeningTag: false,
    endsWithinIgnored: false
  };
  const pattern =
    /<!--[\s\S]*?(-->|$)|\{\{[\s\S]*?(\}\}|$)|<(\/?)([\w:.-]+)((?:"[^"]*"|'[^']*'|[^<>"'])*)>/g;
  for (const match of xml.matchAll(pattern)) {
    const [text, commentEnd, shortcutEnd, slash, name, attributes] = match;
    const atEnd = match.index + text.length === xml.length;
    if (name === undefined) {
      result.endsWithinIgnored = !(commentEnd || shortcutEnd);
    } else if (slash) {
      const index = result.open.lastIndexOf(name);
      if (index === -1) result.unmatched.push(name);
      else result.open.length = index;
    } else if (!attributes.endsWith("/")) {
      result.open.push(name);
      result.endsWithOpeningTag = atEnd;
    }
  }
  return result;
}

const count = (names: string[], name: string) =>
  names.filter((n) => n === name).length;

/**
 * Determines how to complete a tag when `typed` is entered between `before`
 * and `after`.
 *
 * @returns the element to close, or undefined if there is nothing to complete
 */
export function tagToClose(
  before: string,
  typed: string,
  after: string
): string | undefined {
  let scan: Scan;
  if (typed === "/" && before.endsWith("<")) {
    scan = scanTags(before.slice(0, -1));
    if (scan.endsWithinIgnored) return undefined;
  } else if (typed === ">") {
    scan = scanTags(`${before}>`);
    if (!scan.endsWithOpeningTag) return undefined;
  } else {
    return undefined;
  }
  const name = scan.open.at(-1);
  if (!name) return undefined;
  // the closing tag may already be there, e.g. when editing the opening one
  const isClosed =
    count(scanTags(after).unmatched, name) >= count(scan.open, name);
  return isClosed ? undefined : name;
}

/** closes XML tags when typing the `>` of the opening tag or `</` */
export const closeXmlTags = EditorView.inputHandler.of(
  (view, from, to, typed) => {
    if (view.composing || view.state.readOnly || from !== to) return false;
    if (typed !== ">" && typed !== "/") return false;
    const {doc} = view.state;
    const name = tagToClose(
      doc.sliceString(0, from),
      typed,
      doc.sliceString(to)
    );
    if (!name) return false;
    let insert = `/${name}>`;
    let cursor = from + insert.length;
    if (typed === ">") {
      const indent = /^\s*/.exec(doc.lineAt(from).text)[0];
      const content = blockTags.includes(name)
        ? `\n${indent}${" ".repeat(getIndentUnit(view.state))}`
        : "";
      insert = `>${content}${content && `\n${indent}`}</${name}>`;
      cursor = from + 1 + content.length;
    }
    view.dispatch({
      changes: {from, to, insert},
      selection: {anchor: cursor},
      userEvent: "input.type",
      scrollIntoView: true
    });
    return true;
  }
);
