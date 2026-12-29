#!/usr/bin/env node
// Reassemble binary PDFs uploaded as base64 parts and verify SHA-256.
import fs from "fs"; import path from "path"; import crypto from "crypto";
import { fileURLToPath } from "url";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "binaries-manifest.json"), "utf8"));
let ok = 0;
for (const e of manifest.doctor_pdfs) {
  const buf = Buffer.concat(e.parts.map(p => Buffer.from(fs.readFileSync(path.join(root, "..", p), "utf8"), "base64")));
  const sha = crypto.createHash("sha256").update(buf).digest("hex");
  if (buf.length !== e.bytes || sha !== e.sha256) { console.error("MISMATCH", e.file); process.exit(1); }
  fs.writeFileSync(path.join(root, "modules", e.module, "doctors", e.file), buf);
  ok++; console.log("OK", e.module, e.file, buf.length);
}
console.log("ALL_OK", ok);
