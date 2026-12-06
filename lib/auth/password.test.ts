import { hashPassword, verifyPassword } from "./password";

test("salts passwords and verifies only the exact original password", async () => {
  const secret = "correct horse battery staple";
  const [first, second] = await Promise.all([hashPassword(secret), hashPassword(secret)]);
  expect(first).not.toBe(second);
  expect(first).not.toContain(secret);
  expect(await verifyPassword(secret, first)).toBe(true);
  expect(await verifyPassword(secret + " ", first)).toBe(false);
});

test("rejects absent or malformed stored hashes", async () => {
  expect(await verifyPassword("any candidate")).toBe(false);
  expect(await verifyPassword("any candidate", "not-a-hash")).toBe(false);
});
