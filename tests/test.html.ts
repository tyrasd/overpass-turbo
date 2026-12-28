import {describe, expect, it} from "vite-plus/test";

import {formatHTML, raw, sanitizeHTML} from "../js/html";

describe("formatHTML", () => {
  it("escapes strings", () => {
    const value = `<img src=x onerror="alert('1')"> & more`;
    expect(formatHTML`<b title="${value}">${value}</b>`).toBe(
      `<b title="&lt;img src=x onerror=&quot;alert(&#39;1&#39;)&quot;&gt; &amp; more">&lt;img src=x onerror=&quot;alert(&#39;1&#39;)&quot;&gt; &amp; more</b>`
    );
  });
  it("keeps characters outside of ASCII", () => {
    expect(formatHTML`${"Zürich – 東京 100%"}`).toBe("Zürich – 東京 100%");
  });
  it("shows numbers, but no empty values", () => {
    expect(formatHTML`${0}|${null}|${undefined}|${false}|${""}`).toBe("0||||");
  });
  it("formats objects as attributes", () => {
    expect(
      formatHTML`<input${{type: "text", checked: true, disabled: false, title: null, value: '"><b>'}}>`
    ).toBe(`<input type="text" checked value="&quot;&gt;&lt;b&gt;">`);
  });
  it("inserts raw html as is", () => {
    const item = formatHTML`<li>${"<"}</li>`;
    expect(formatHTML`<ul>${raw(item)}</ul>`).toBe("<ul><li>&lt;</li></ul>");
  });
});

describe("sanitizeHTML", () => {
  it("keeps the formatting of overpass errors", () => {
    const div = document.createElement("div");
    div.innerHTML = sanitizeHTML(
      `<p><strong style="color:#FF0000">Error</strong>: line 1: parse error: Unknown type &quot;foo&quot; &lt;b&gt; </p>`
    );
    expect(div.querySelector("p > strong").textContent).toBe("Error");
    expect(div.querySelector("strong").getAttribute("style")).toMatch(
      /^color: /
    );
    expect(div.textContent).toBe(
      `Error: line 1: parse error: Unknown type "foo" <b> `
    );
  });
  it("keeps plain text", () => {
    expect(sanitizeHTML(`pq: syntax error at or near "a" < 1`)).toBe(
      "pq: syntax error at or near &quot;a&quot; &lt; 1"
    );
  });
  it("drops everything active", () => {
    expect(
      sanitizeHTML(
        `<h1 onclick="alert(0)">Error</h1>a<img src=x onerror="alert(1)">b<script>alert(2)</script><svg onload=alert(3)></svg><a href="javascript:alert(4)">c</a>`
      )
    ).toBe("<h1>Error</h1>ab<a>c</a>");
  });
  it("opens links to web pages in a new tab", () => {
    expect(sanitizeHTML(`<a href="https://a.org/?a=1&amp;b=2">a</a>`)).toBe(
      `<a href="https://a.org/?a=1&amp;b=2" target="_blank">a</a>`
    );
  });
});
