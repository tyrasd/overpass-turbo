import tag2link from "tag2link/index.json";

import {showDialog} from "./dialog";
import {formatHTML, raw} from "./html";
import i18n from "./i18n";
import {loadObject} from "./josmRemoteControl";
import settings from "./settings";

const _tag2link = tag2link.filter(
  (i) => !i.url.startsWith("https://unavatar.now.sh")
);

/**
 * Loads the given objects (e.g. `n1,w2`) in JOSM, and displays an error if it
 * cannot be reached. Returns whether JOSM accepted them.
 */
export async function editInJosm(objects: string): Promise<boolean> {
  try {
    await loadObject(objects);
    return true;
  } catch (error) {
    console.error("JOSM remote control load_object failed", error);
    showDialog(
      i18n.t("error.remote.title"),
      formatHTML`<p>${i18n.t("error.remote.not_found")}</p>`,
      [{name: i18n.t("dialog.dismiss")}]
    );
    return false;
  }
}

function editLink(type: string, id: string): string {
  if (settings.editor_preference === "josm") {
    const prefix = type === "node" ? "n" : type === "way" ? "w" : "r";
    return formatHTML` <a href="#" class="edit-link josm-edit" data-objects="${prefix}${id}">✏</a>`;
  }
  return formatHTML` <a href="//www.openstreetmap.org/edit?${type}=${id}" target="_blank" class="edit-link">✏</a>`;
}

function link(href: string, text: string): string {
  return formatHTML`<a href="${href}" target="_blank">${text}</a>`;
}

/** turns all matches of the (global) pattern into links, and escapes the rest */
function linkify(
  text: string,
  pattern: RegExp,
  href: (match: string) => string
): string | undefined {
  let html = "";
  let end = 0;
  for (const match of text.matchAll(pattern)) {
    html += formatHTML`${text.slice(end, match.index)}`;
    html += link(href(match[0]), match[0]);
    end = match.index + match[0].length;
  }
  if (end === 0) return undefined;
  return html + formatHTML`${text.slice(end)}`;
}

function linkifyUrls(text: string): string | undefined {
  // hyperlinks for http,https and ftp URLs
  return linkify(
    text,
    /\b(?:(?:https?|ftp):\/\/|www\d?\.|[a-z0-9.-]+[.][a-z]{2,4}\/)(?:\([^\s()<>]*\)|[^\s()<>])*(?:\([^\s()<>]*\)|[^\s`!()[\]{};:'".,<>?«»“”‘’])/gim,
    (url) => (/^(https?|ftp):\/\//i.test(url) ? url : `http://${url}`)
  );
}

/** the value of a tag as html, with links to the things it refers to */
function tagValue(k: string, v: string): string {
  if (/^https?:\/\//i.test(v)) {
    const html = linkifyUrls(v);
    if (html) return html;
  }
  // hyperlinks for wikipedia entries
  const wikipedia =
    k.match(/^wikipedia:([\w-]+)$/) ||
    (/(^|:)wikipedia$/.test(k) && v.match(/^([a-zA-Z-]+):(.*)$/));
  if (wikipedia) {
    const page = (wikipedia[2] ?? v).replace(/#.*$/, (match) =>
      // 'Target page#Section header' -> 'Target page#Section_header'
      match.replace(/ /g, "_")
    );
    return link(`//${wikipedia[1]}.wikipedia.org/wiki/${page}`, v);
  }
  // hyperlinks for wikidata entries
  if (/(^|:)wikidata$/.test(k)) {
    const html = linkify(v, /Q[0-9]+/g, (q) => `//www.wikidata.org/wiki/${q}`);
    if (html) return html;
  }
  // hyperlinks for wikimedia-commons entries
  if (k == "wikimedia_commons" && /^(Category|File):/.test(v))
    return link(`//commons.wikimedia.org/wiki/${v}`, v);
  // hyperlinks for mapillary entries
  if (/^mapillary(:|$)/.test(k) && /^[-a-zA-Z0-9_]+$/.test(v))
    return link(`https://www.mapillary.com/app?focus=photo&pKey=${v}`, v);

  const html =
    linkifyUrls(v) ||
    // hyperlinks for email addresses
    linkify(
      v,
      /[^\s()<>]+@[^\s()<>]+[^\s`!()[\]{};:'".,<>?«»“”‘’]/g,
      (email) => `mailto:${email}`
    );
  if (html) return html;
  // hyperlinks from tag2link
  const rule = _tag2link.find((i) => i.key === `Key:${k}`);
  // Rules which use the whole value as url would allow any protocol, such as
  // `javascript:`. The proper urls among those are handled above.
  if (rule?.url && (!rule.url.startsWith("$1") || v.startsWith("//")))
    return link(
      rule.url.replace(/\$1/g, () => v),
      v
    );
  return formatHTML`${v}`;
}

function metaValue(k: string, v: string): string {
  if (k == "user" || k == "changeset")
    return link(`//www.openstreetmap.org/${k}/${v}`, v);
  return formatHTML`${v}`;
}

function listItem(k: string, value: string): string {
  return formatHTML`<li><span class="is-family-monospace"><span class="tag-key" dir="auto">${k}</span> = <span class="tag-value" dir="auto">${raw(value)}</span></span></li>`;
}

export function featurePopupContent(feature: GeoJSON.Feature) {
  let popup = "";
  const {type, id, tags, relations, meta, tainted} = feature.properties ?? {};
  if (type == "node" || type == "way" || type == "relation") {
    const key = `popup.${type}`;
    popup += formatHTML`<h4 class="title is-4"><span class="t" data-t="${key}">${i18n.t(key)}</span> <a href="//www.openstreetmap.org/${type}/${id}" target="_blank">${id}</a>${raw(editLink(type, id))}</h4>`;
  } else if (id)
    popup += formatHTML`<h5 class="subtitle is-5">${type || ""} #${id}</h5>`;
  if (tags && Object.keys(tags).length > 0) {
    popup += formatHTML`<h5 class="subtitle is-5"><span class="t" data-t="popup.tags">${i18n.t("popup.tags")}</span> <span class="tag is-info is-light">${Object.keys(tags).length}</span></h5><ul>`;
    for (const [k, v] of Object.entries(tags))
      popup += listItem(k, tagValue(k, String(v)));
    popup += "</ul>";
  }
  if (relations && Object.keys(relations).length > 0) {
    popup += formatHTML`<h3 class="title is-4"><span class="t" data-t="popup.relations">${i18n.t("popup.relations")}</span> <span class="tag is-info is-light">${Object.keys(relations).length}</span></h3><ul>`;
    for (const {rel, reltags, role} of Object.values<any>(relations)) {
      popup += formatHTML`<li><a href="//www.openstreetmap.org/relation/${rel}" target="_blank">${rel}</a>`;
      const description = [reltags?.type, reltags?.ref, reltags?.name]
        .filter(Boolean)
        .join(" ");
      if (description) popup += formatHTML` <i>${description}</i>`;
      if (role) popup += formatHTML` as <i>${role}</i>`;
      popup += "</li>";
    }
    popup += "</ul>";
  }
  if (meta && Object.keys(meta).length > 0) {
    popup += formatHTML`<h4 class="subtitle is-5"><span class="t" data-t="popup.metadata">${i18n.t("popup.metadata")}</span></h4><ul>`;
    for (const [k, v] of Object.entries(meta))
      popup += listItem(k, metaValue(k, String(v)));
    popup += "</ul>";
  }

  if (feature.geometry.type == "Point") {
    const [lon, lat] = feature.geometry.coordinates;
    popup += formatHTML`<h3 class="subtitle is-5"><span class="t" data-t="popup.coordinates">${i18n.t("popup.coordinates")}</span></h3><p><a href="geo:${lat},${lon}">${lat} / ${lon}</a> <small>(lat/lon)</small></p>`;
  }
  if (
    ["LineString", "Polygon", "MultiPolygon"].includes(feature.geometry.type) &&
    tainted == true
  )
    popup += formatHTML`<p><strong class="t" data-t="popup.incomplete_geometry">${i18n.t("popup.incomplete_geometry")}</strong></p>`;
  return popup;
}
