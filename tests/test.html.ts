import {describe, expect, it} from "vite-plus/test";

import {formatHTML, raw} from "../js/html";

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
