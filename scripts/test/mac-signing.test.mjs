// issue: FG-017
// D52: the Mac signing scripts, run against stand-ins for `security` and `codesign`, so no key,
// certificate or keychain item is ever made. The secret values below are fake.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const mac = (f) => join(root, "scripts", "mac", f);
const onMac = process.platform === "darwin";
const HASH = "0123456789ABCDEF0123456789ABCDEF01234567";
const FAKE_P12 = Buffer.from("fake-p12-bytes").toString("base64");
const FAKE_PW = "fake-p12-password-zz9";

function stubs(extra = {}) {
  const dir = mkdtempSync(join(tmpdir(), "ksf-stubs-"));
  const log = join(dir, "calls.log");
  writeFileSync(log, "");
  const script = (name, body) => {
    writeFileSync(join(dir, name), `#!/bin/sh\n${body}\n`);
    chmodSync(join(dir, name), 0o755);
  };
  script("security", `echo "security $*" >> "${log}"
case "$1" in
  list-keychains) if [ "$2" = "-d" ] && [ "$#" -eq 3 ]; then echo '    "/Users/x/Library/Keychains/login.keychain-db"'; fi ;;
  find-identity) case "$*" in *" -v "*) echo "     0 valid identities found" ;; *) echo '  1) ${HASH} "KS Suite Mac Signing" (CSSMERR_TP_NOT_TRUSTED)'; echo "     1 identities found" ;; esac ;;
  find-certificate) echo "-----BEGIN CERTIFICATE-----" ;;
esac
exit 0`);
  script("codesign", extra.codesign ?? `echo "codesign $*" >> "${log}"
prev=""
for a in "$@"; do
  if [ "$prev" = "-r" ]; then echo "REQ: $(cat "$a")" >> "${log}"; fi
  prev=$a
done
exit 0`);
  return { dir, log, env: { ...process.env, PATH: `${dir}:${process.env.PATH}` } };
}
const run = (cmd, args, env) => spawnSync(cmd, args, { env, encoding: "utf8" });
const calls = (s) => readFileSync(s.log, "utf8");

function importEnv(s, vars) {
  const tmp = mkdtempSync(join(tmpdir(), "ksf-runner-"));
  const out = join(tmp, "out");
  const genv = join(tmp, "env");
  writeFileSync(out, "");
  writeFileSync(genv, "");
  return {
    tmp,
    out,
    genv,
    env: { ...s.env, RUNNER_TEMP: tmp, GITHUB_OUTPUT: out, GITHUB_ENV: genv, KS_MAC_CERT_P12_BASE64: "", KS_MAC_CERT_PASSWORD: "", KS_MAC_REQUIRE_CERT: "", GITHUB_EVENT_NAME: "workflow_dispatch", ...vars },
  };
}

test("no secrets (a fork, a DEV rehearsal): ad hoc with a clear warning, no keychain touched", { skip: !onMac }, () => {
  const s = stubs();
  const e = importEnv(s, {});
  const r = run("sh", [mac("import-cert.sh")], e.env);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /::warning[^\n]*AD HOC/);
  assert.match(readFileSync(e.out, "utf8"), /^mode=adhoc$/m);
  assert.match(readFileSync(e.out, "utf8"), /^identity=-$/m);
  assert.equal(calls(s), "");
});

test("no secrets on a real release: an error, not an ad hoc build", { skip: !onMac }, () => {
  const s = stubs();
  const r = run("sh", [mac("import-cert.sh")], importEnv(s, { KS_MAC_REQUIRE_CERT: "true" }).env);
  assert.equal(r.status, 1);
  assert.match(r.stdout, /::error/);
  assert.equal(calls(s), "");
});

test("only one of the two secrets is an error", { skip: !onMac }, () => {
  const s = stubs();
  const r = run("sh", [mac("import-cert.sh")], importEnv(s, { KS_MAC_CERT_PASSWORD: FAKE_PW }).env);
  assert.equal(r.status, 1);
  assert.equal(calls(s), "");
});

test("a pull request run never imports, and secrets in one are an error", { skip: !onMac }, () => {
  const s = stubs();
  const clean = run("sh", [mac("import-cert.sh")], importEnv(s, { GITHUB_EVENT_NAME: "pull_request" }).env);
  assert.equal(clean.status, 0);
  assert.match(clean.stdout, /ad hoc/);
  const leaked = run("sh", [mac("import-cert.sh")], importEnv(s, { GITHUB_EVENT_NAME: "pull_request_target", KS_MAC_CERT_P12_BASE64: FAKE_P12, KS_MAC_CERT_PASSWORD: FAKE_PW }).env);
  assert.equal(leaked.status, 1);
  assert.equal(calls(s), "");
});

test("with the secrets: temporary keychain, identity by hash, nothing secret printed, clean-up deletes it", { skip: !onMac }, () => {
  const s = stubs();
  const e = importEnv(s, { KS_MAC_CERT_P12_BASE64: FAKE_P12, KS_MAC_CERT_PASSWORD: FAKE_PW });
  const r = run("sh", [mac("import-cert.sh")], e.env);
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const outText = readFileSync(e.out, "utf8");
  assert.match(outText, /^mode=cert$/m);
  assert.match(outText, new RegExp(`^identity=${HASH}$`, "m"));
  const everything = r.stdout + r.stderr + outText + readFileSync(e.genv, "utf8");
  assert.ok(!everything.includes(FAKE_PW) && !everything.includes(FAKE_P12), "no secret in any output");
  const c = calls(s);
  assert.match(c, /security create-keychain/);
  assert.match(c, /security set-key-partition-list/);
  assert.ok(!existsSync(join(e.tmp, "ks-mac-signing.p12")), "the .p12 file is removed");
  const kc = readFileSync(e.genv, "utf8").match(/^KS_MAC_KEYCHAIN=(.+)$/m)[1];
  const clean = run("sh", [mac("remove-keychain.sh")], { ...e.env, KS_MAC_KEYCHAIN: kc });
  assert.equal(clean.status, 0);
  assert.ok(calls(s).includes(`security delete-keychain ${kc}`));
  assert.deepEqual(readdirSync(e.tmp).filter((f) => f.startsWith("ks-mac")), []);
});

test("a failed import still names the keychain (so it is deleted) and says nothing secret", { skip: !onMac }, () => {
  const s = stubs();
  writeFileSync(
    join(s.dir, "security"),
    `#!/bin/sh\necho "security $*" >> "${s.log}"\ncase "$1" in list-keychains) echo '    "/x/login.keychain-db"';; import) echo "bad ${FAKE_PW}" >&2; exit 1;; esac\nexit 0\n`,
  );
  const e = importEnv(s, { KS_MAC_CERT_P12_BASE64: FAKE_P12, KS_MAC_CERT_PASSWORD: FAKE_PW });
  const r = run("sh", [mac("import-cert.sh")], e.env);
  assert.equal(r.status, 1);
  assert.ok(!(r.stdout + r.stderr).includes(FAKE_PW));
  assert.match(readFileSync(e.genv, "utf8"), /^KS_MAC_KEYCHAIN=/m);
});

function fakeApp() {
  const app = join(mkdtempSync(join(tmpdir(), "ksf-app-")), "KS Forge.app");
  const c = join(app, "Contents");
  const fw = join(c, "Frameworks", "X.framework", "Versions", "A");
  mkdirSync(join(c, "MacOS"), { recursive: true });
  mkdirSync(fw, { recursive: true });
  mkdirSync(join(c, "Resources", "deep", "er"), { recursive: true });
  writeFileSync(
    join(c, "Info.plist"),
    `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0"><dict><key>CFBundleIdentifier</key><string>com.ks.forge</string><key>CFBundleExecutable</key><string>ks-forge</string></dict></plist>\n`,
  );
  copyFileSync("/usr/bin/true", join(c, "MacOS", "ks-forge"));
  copyFileSync("/usr/bin/true", join(fw, "X"));
  copyFileSync("/usr/bin/true", join(c, "Resources", "deep", "er", "helper"));
  writeFileSync(join(c, "Resources", "notes.txt"), "text");
  return app;
}

test("sign-app signs nested code deepest first, then the app with identifier + certificate, never a cdhash", { skip: !onMac }, () => {
  const s = stubs();
  const app = fakeApp();
  const r = run("sh", [mac("sign-app.sh"), app, HASH], s.env);
  assert.equal(r.status, 0, r.stderr);
  const lines = calls(s).split("\n").filter((l) => l.startsWith("codesign --force"));
  assert.equal(lines.length, 4, calls(s));
  // Files first (the helper is deepest), the framework bundle after its file, the app last.
  const pos = (needle) => lines.findIndex((l) => l.endsWith(needle));
  assert.ok(pos("/er/helper") >= 0 && pos("Versions/A/X") >= 0 && pos("X.framework") >= 0);
  assert.ok(pos("Versions/A/X") < pos("X.framework"), "a framework is sealed over files that are already signed");
  assert.ok(lines[3].endsWith(app), "the app last");
  assert.ok(!lines.slice(0, 3).some((l) => l.endsWith("/MacOS/ks-forge")), "the main program is signed with the app");
  assert.ok(lines.every((l) => l.includes("--options runtime") && l.includes(`--sign ${HASH}`)));
  assert.ok(!lines.some((l) => l.includes("--deep")), "no --deep");
  assert.ok(calls(s).includes(`REQ: designated => identifier "com.ks.forge" and certificate leaf = H"${HASH.toLowerCase()}"`));
  assert.ok(!/cdhash/.test(calls(s)));
  assert.ok(calls(s).includes("codesign --verify --deep --strict"));
});

test("sign-app with '-' signs ad hoc and says so", { skip: !onMac }, () => {
  const s = stubs();
  const r = run("sh", [mac("sign-app.sh"), fakeApp(), "-"], s.env);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /AD HOC/);
  assert.ok(!calls(s).includes("REQ:"));
});

const verifyStub = (dr, sig = "Signature size=1") => `case "$*" in
  *"-d -r-"*) echo '# designated => ${dr}' >&2 ;;
  *"-dv"*) echo "${sig}" >&2 ;;
  *) echo "valid on disk" >&2 ;;
esac
exit 0`;

test("verify-signed accepts identifier + this certificate, and refuses a cdhash, ad hoc, or another certificate", { skip: !onMac }, () => {
  const app = fakeApp();
  const good = `identifier "com.ks.forge" and certificate leaf = H"${HASH.toLowerCase()}"`;
  const v = (dr, sig) => run("sh", [mac("verify-signed.sh"), app, HASH], stubs({ codesign: verifyStub(dr, sig) }).env);
  const ok = v(good);
  assert.equal(ok.status, 0, ok.stderr);
  const cd = v('cdhash H"abcd"');
  assert.equal(cd.status, 1);
  assert.match(cd.stderr, /cdhash/);
  assert.equal(v(good, "Signature=adhoc").status, 1);
  assert.equal(v(good.replace(HASH.toLowerCase(), "ff".repeat(20))).status, 1);
  assert.equal(v(good.replace("com.ks.forge", "com.other")).status, 1);
});

test("make-signing-cert --dry-run creates nothing; it refuses to overwrite and refuses a git repository", { skip: !onMac }, () => {
  const home = mkdtempSync(join(tmpdir(), "ksf-home-"));
  const env = { ...process.env, HOME: home };
  const dry = run("sh", [mac("make-signing-cert.sh"), "--dry-run"], env);
  assert.equal(dry.status, 0, dry.stderr);
  assert.match(dry.stdout, /Dry run: nothing was created/);
  assert.match(dry.stdout, /nothing is added to any keychain/);
  assert.deepEqual(readdirSync(home), []);
  const out = join(home, "out");
  mkdirSync(out);
  writeFileSync(join(out, "ks-suite-mac-signing.p12"), "x");
  const over = run("sh", [mac("make-signing-cert.sh"), "--dry-run", "--out-dir", out], env);
  assert.equal(over.status, 1);
  assert.match(over.stderr, /already exists/);
  const inRepo = run("sh", [mac("make-signing-cert.sh"), "--dry-run", "--out-dir", join(root, "not-here")], env);
  assert.equal(inRepo.status, 1);
  assert.match(inRepo.stderr, /git repository/);
  assert.ok(!existsSync(join(root, "not-here")));
  assert.equal(run("sh", [mac("make-signing-cert.sh"), "--bogus"], env).status, 2);
});

test("the release workflow gives the secrets to one step, signs after the build, and always removes the keychain", () => {
  const wf = readFileSync(join(root, ".github", "workflows", "release.yml"), "utf8");
  assert.ok(!/^\s*pull_request/m.test(wf.split("\njobs:")[0]), "no pull request trigger");
  const windowsAt = wf.indexOf("\n  windows:");
  const macJob = wf.slice(wf.indexOf("\n  mac:"), windowsAt);
  assert.ok(!/KS_MAC_CERT/.test(wf.slice(windowsAt)), "the Windows and publish jobs never see the signing secrets");
  const steps = macJob.split(/\n      - /).slice(1);
  const withSecrets = steps.filter((st) => /secrets\.KS_MAC_CERT/.test(st));
  assert.equal(withSecrets.length, 1);
  assert.match(withSecrets[0], /scripts\/mac\/import-cert\.sh/);
  const at = (re) => steps.findIndex((st) => re.test(st));
  const [build, imp, sign, verify, clean, selftest, dmg] = [/npm run tauri build/, /import-cert\.sh/, /sign-app\.sh/, /verify-signed\.sh/, /remove-keychain\.sh/, /selftest\.mjs/, /make-dmg\.sh/].map(at);
  assert.ok(build >= 0 && build < imp && imp < sign && sign < verify && verify < clean && clean < selftest && selftest < dmg, "order");
  assert.match(steps[clean], /if: always\(\)/);
  assert.ok(!/KS_MAC_CERT|secrets\./.test(steps[sign] + steps[verify] + steps[clean]), "only the import step has the secrets");
});
