// issue: FG-013
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const KEYS = ["NSDesktopFolderUsageDescription", "NSDocumentsFolderUsageDescription", "NSDownloadsFolderUsageDescription"];
const read = (...p) => readFileSync(join(root, "desktop", "mac", ...p), "utf8");

test("Info.plist has the three folder purpose strings and lists English and Hindi", () => {
  const plist = read("Info.plist");
  for (const k of KEYS) assert.match(plist, new RegExp(`<key>${k}</key>\\s*<string>[^<]{20,}</string>`));
  assert.match(plist, /<key>CFBundleLocalizations<\/key>\s*<array>\s*<string>en<\/string>\s*<string>hi<\/string>/);
});

test("English and Hindi InfoPlist.strings carry the same keys, and Hindi is Devanagari", () => {
  const en = read("en.lproj", "InfoPlist.strings");
  const hi = read("hi.lproj", "InfoPlist.strings");
  for (const k of KEYS) {
    assert.match(en, new RegExp(`"${k}" = "[^"]{20,}";`));
    const m = hi.match(new RegExp(`"${k}" = "([^"]{20,})";`));
    assert.ok(m, k);
    assert.match(m[1], /[ऀ-ॿ]/);
  }
});

test("the Mac config copies both strings files into the bundle's Resources", () => {
  const conf = JSON.parse(read("tauri.conf.json"));
  const files = conf.bundle.macOS.files;
  assert.equal(files["Resources/en.lproj/InfoPlist.strings"], "../../desktop/mac/en.lproj/InfoPlist.strings");
  assert.equal(files["Resources/hi.lproj/InfoPlist.strings"], "../../desktop/mac/hi.lproj/InfoPlist.strings");
});
