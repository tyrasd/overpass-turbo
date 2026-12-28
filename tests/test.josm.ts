import {afterEach, describe, expect, it, vi} from "vite-plus/test";

import {showDialog} from "../js/dialog";
import {editInJosm} from "../js/popup";

vi.mock("../js/dialog", () => ({showDialog: vi.fn()}));

describe("editInJosm", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.mocked(showDialog).mockReset();
  });

  it("loads the object", async () => {
    const fetch = vi.fn(async () => new Response("OK"));
    vi.stubGlobal("fetch", fetch);
    expect(await editInJosm("w10")).toBe(true);
    expect(fetch).toHaveBeenCalledOnce();
    expect(String(fetch.mock.calls[0])).toContain("load_object?objects=w10");
    expect(showDialog).not.toHaveBeenCalled();
  });

  it("displays an error if JOSM cannot be reached or rejects", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fetch = vi.fn().mockRejectedValueOnce(new TypeError("no JOSM"));
    fetch.mockResolvedValueOnce(new Response("", {status: 403}));
    vi.stubGlobal("fetch", fetch);
    expect(await editInJosm("w10")).toBe(false);
    expect(await editInJosm("w10")).toBe(false);
    expect(showDialog).toHaveBeenCalledTimes(2);
  });
});
