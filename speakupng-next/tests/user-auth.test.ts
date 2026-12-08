import { test } from "node:test";
import assert from "node:assert/strict";

import {
  createUserSessionToken,
  hashPassword,
  normalizePhone,
  verifyPassword,
  verifyUserSessionToken,
} from "../lib/user-auth";

test("password hashing round-trips and rejects wrong passwords", async () => {
  const stored = await hashPassword("correct horse");
  assert.equal(await verifyPassword("correct horse", stored), true);
  assert.equal(await verifyPassword("wrong horse", stored), false);
  assert.equal(await verifyPassword("correct horse", "not-a-hash"), false);
});

test("the same password hashes differently each time (random salt)", async () => {
  const a = await hashPassword("same-password");
  const b = await hashPassword("same-password");
  assert.notEqual(a, b);
  assert.equal(await verifyPassword("same-password", a), true);
  assert.equal(await verifyPassword("same-password", b), true);
});

test("user session tokens verify, and tampered tokens do not", () => {
  const token = createUserSessionToken({ id: "acct-1", phone: "08030000000" });
  const session = verifyUserSessionToken(token);
  assert.equal(session?.sub, "acct-1");
  assert.equal(session?.phone, "08030000000");

  const [body, sig] = token.split(".");
  assert.equal(verifyUserSessionToken(`${body}.${sig}x`), null);
  assert.equal(verifyUserSessionToken(`x${body}.${sig}`), null);
  assert.equal(verifyUserSessionToken(""), null);
  assert.equal(verifyUserSessionToken(null), null);
  assert.equal(verifyUserSessionToken("no-dot-here"), null);
});

test("normalizePhone accepts real numbers and rejects the rest", () => {
  assert.equal(normalizePhone("0803 000 0000"), "08030000000");
  assert.equal(normalizePhone("+234 803 000 0000"), "+2348030000000");
  assert.equal(normalizePhone("(0803) 000-0000"), "08030000000");
  assert.equal(normalizePhone("123"), null);
  assert.equal(normalizePhone("not a phone"), null);
  assert.equal(normalizePhone(""), null);
  assert.equal(normalizePhone(8030000000), null);
  assert.equal(normalizePhone(null), null);
});
