import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const keyBytes = 64;
const options = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const dummySalt = Buffer.alloc(16);
const dummyKey = Buffer.alloc(keyBytes);

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keyBytes, options, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return `scrypt-v1:${salt.toString("hex")}:${key.toString("hex")}`;
}

export async function verifyPassword(password: string, stored?: string): Promise<boolean> {
  const parsed = stored && /^scrypt-v1:([0-9a-f]{32}):([0-9a-f]{128})$/.exec(stored);
  // Perform equivalent work even when the account does not exist.
  const key = await derive(password, parsed ? Buffer.from(parsed[1], "hex") : dummySalt);
  const matches = timingSafeEqual(key, parsed ? Buffer.from(parsed[2], "hex") : dummyKey);
  return Boolean(parsed) && matches;
}
