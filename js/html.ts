// building html strings safely

/** html to be inserted as is by {@link formatHTML}, see {@link raw} */
class RawHTML {
  constructor(readonly html: string) {}
}

type AttributeValue = string | number | boolean | null | undefined;
type Attributes = {[name: string]: AttributeValue};

/** escape strings to show them directly in the html. */
export function htmlentities(str: unknown): string {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Marks a string as html which {@link formatHTML} must not escape. Only use it
 * for the output of `formatHTML` and for translations containing markup, never
 * for data.
 */
export function raw(html: string): RawHTML {
  return new RawHTML(html);
}

/**
 * Format an HTML string using a template literal.
 *
 * Interpolated values can be strings, which will be escaped;
 * html marked by {@link raw}, which is inserted as is;
 * or objects, which will be treated as attributes,
 * where the values can be booleans (present or absent),
 * strings (will be escaped), or null/undefined.
 *
 * Escaping doesn't make urls safe: check the protocol of links to user data.
 *
 * @example
 * const html = formatHTML`
 * <div>
 *   <span class="title">${item.title}</span>
 *   <span class="description">${item.description}</span>
 *   <input ${{
 *     type: "checkbox", // `type="checkbox"`
 *     checked: true, // `checked` (boolean attribute, no value)
 *     disabled, // `` (not included in the output)
 *     value: item.value // will be escaped
 *   }}>
 * </div>
 * `;
 */
export function formatHTML(
  strings: TemplateStringsArray,
  ...values: (AttributeValue | RawHTML | Attributes)[]
): string {
  return strings.map((string, i) => string + formatValue(values[i])).join("");
}

function formatValue(value: AttributeValue | RawHTML | Attributes): string {
  if (value === null || value === undefined || value === false) return "";
  if (value instanceof RawHTML) return value.html;
  if (typeof value !== "object") return htmlentities(value);
  return Object.entries(value)
    .filter(([, v]) => v !== null && v !== undefined && v !== false)
    .map(([name, v]) =>
      v === true ? ` ${name}` : ` ${name}="${htmlentities(v)}"`
    )
    .join("");
}
