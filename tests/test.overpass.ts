import {afterEach, describe, expect, it, vi} from "vite-plus/test";

import overpass from "../js/overpass";

describe("Overpass text responses", () => {
  const originalHandlers = overpass.handlers;
  afterEach(() => {
    overpass.handlers = originalHandlers;
  });

  async function runResponse(text: string) {
    const onQueryError = vi.fn();
    const onEmptyMap = vi.fn();
    let processing: Promise<void>;
    overpass.handlers = {
      onQueryError,
      onEmptyMap,
      onDataReceived(...args) {
        processing = args[5]();
      }
    };
    // Use a cached response to exercise the result handler without a network request.
    const query = "out;";
    const response = {status: 200, statusText: "OK", text};
    overpass.run_query(
      query,
      "OverpassQL",
      {[query]: [text, response]},
      false,
      "https://example.com/api/",
      {},
      ""
    );
    await processing;
    return {onQueryError, onEmptyMap};
  }

  it("does not treat Error in CSV data as a query error", async () => {
    const text = "@id,@type,name\n353969638,way,Trial and Error\n";
    const {onQueryError, onEmptyMap} = await runResponse(text);
    expect(onQueryError).not.toHaveBeenCalled();
    expect(onEmptyMap).toHaveBeenCalledWith(
      "waiter.unstructured_data_returned",
      "unknown"
    );
    expect(overpass.resultText).toBe(text);
  });

  it("still reports HTML query errors", async () => {
    const text = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html><body><p><strong style="color:#FF0000">Error</strong>: line 1: parse error: Unknown type</p></body></html>`;
    const {onQueryError, onEmptyMap} = await runResponse(text);
    expect(onQueryError).toHaveBeenCalledOnce();
    expect(onQueryError.mock.calls[0][0]).toContain("parse error");
    expect(onEmptyMap).toHaveBeenCalledWith(
      "waiter.an_error_occurred",
      "error"
    );
  });

  it("still reports SQL errors", async () => {
    const {onQueryError} = await runResponse("sql: syntax error");
    expect(onQueryError).toHaveBeenCalledOnce();
  });
});
