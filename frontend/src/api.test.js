import assert from "node:assert/strict";
import test from "node:test";
import { apiBase } from "./api.js";

test("uses a configured API origin and preserves local and same-origin defaults", () => {
  assert.equal(apiBase(" https://backend.example/api/ ", "app.example"), "https://backend.example");
  assert.equal(apiBase("https://backend.example/api/api///", "app.example"), "https://backend.example");
  assert.equal(apiBase("https://backend.example///", "app.example"), "https://backend.example");
  assert.equal(apiBase(undefined, "127.0.0.1"), "http://127.0.0.1:8000");
  assert.equal(apiBase("", "localhost"), "http://127.0.0.1:8000");
  assert.equal(apiBase(undefined, "app.example"), "");
});
