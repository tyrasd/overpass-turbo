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

const formattingTags = new Set(
  "a,b,blockquote,br,center,code,dd,div,dl,dt,em,h1,h2,h3,h4,h5,h6,hr,i,li,ol,p,pre,small,span,strong,sub,sup,table,tbody,td,th,thead,tr,tt,u,ul".split(
    ","
  )
);
const droppedTags = "script,style,title,template,noscript,iframe,object";

/**
 * Keeps the formatting of html from other sources, such as an error page, but
 * drops everything active: scripts, event handlers, images, forms, …
 */
export function sanitizeHTML(html: string): string {
  // scripts are not run, and images not loaded in a parsed document
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll(droppedTags).forEach((e) => e.remove());
  return sanitizeChildren(doc.body);
}

function sanitizeChildren(parent: Node): string {
  return Array.from(parent.childNodes, (node) => {
    if (node.nodeType === Node.TEXT_NODE)
      return formatHTML`${node.textContent}`;
    if (!(node instanceof Element)) return "";
    const children = sanitizeChildren(node);
    const tag = node.localName;
    if (!formattingTags.has(tag)) return children;
    const color = (node as HTMLElement).style?.color;
    const href = tag === "a" ? node.getAttribute("href") : null;
    const attributes = {
      style: color ? `color: ${color}` : null,
      ...(/^(https?:)?\/\//i.test(href ?? "") && {href, target: "_blank"})
    };
    const start = formatHTML`<${raw(tag)}${attributes}>`;
    return tag === "br" || tag === "hr"
      ? start
      : `${start}${children}</${tag}>`;
  }).join("");
}
