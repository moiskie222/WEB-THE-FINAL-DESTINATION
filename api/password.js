import crypto from "node:crypto";

export function passwordHash(password) {
  const salt = crypto.randomBytes(16);
  return `scrypt$${salt.toString("hex")}$${crypto.scryptSync(password, salt, 64).toString("hex")}`;
}

export function verifyPassword(password, encoded) {
  if (typeof encoded !== "string") return false;
  const [kind, saltHex, hashHex] = encoded.split("$");
  if (kind !== "scrypt" || !/^[a-f0-9]{32}$/i.test(saltHex || "") ||
      !/^[a-f0-9]{128}$/i.test(hashHex || "")) return false;
  const expected = Buffer.from(hashHex, "hex");
  return crypto.timingSafeEqual(crypto.scryptSync(password, Buffer.from(saltHex, "hex"), 64), expected);
}
