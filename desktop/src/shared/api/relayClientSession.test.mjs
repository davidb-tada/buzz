import assert from "node:assert/strict";
import test from "node:test";

import { normalizeRelayError } from "./relayClientSession.ts";

test("Error instance passes through unchanged", () => {
  const error = new Error("original");
  assert.equal(normalizeRelayError(error, "fallback"), error);
});

test("non-empty string becomes an Error with that message", () => {
  const error = normalizeRelayError("string error", "fallback");
  assert.ok(error instanceof Error);
  assert.equal(error.message, "string error");
});

test("empty string falls back to the provided message", () => {
  const error = normalizeRelayError("", "fallback message");
  assert.equal(error.message, "fallback message");
});

test("non-Error object falls back to the provided message", () => {
  const error = normalizeRelayError({ notError: true }, "fallback message");
  assert.equal(error.message, "fallback message");
});
