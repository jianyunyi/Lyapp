import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import test from "node:test";

const config = () => JSON.parse(readFileSync(new URL("../src-tauri/tauri.conf.json", import.meta.url), "utf8"));

test("the Windows desktop package carries its own service and installs for the current user", () => {
  const { identifier, bundle, build } = config();
  assert.equal(identifier, "com.travelverse.desktop");
  assert.deepEqual(bundle.targets, ["nsis"]);
  assert.deepEqual(bundle.externalBin, ["binaries/travelverse-api"]);
  assert.equal(bundle.windows.nsis.installMode, "currentUser");
  assert.equal(build.frontendDist, "../dist");
  assert.equal(build.devUrl, "http://127.0.0.1:1420");
});

test("desktop window uses the approved dimensions and bundled frontend", () => {
  const { app } = config();
  assert.equal(app.windows.length, 1);
  const [window] = app.windows;
  assert.equal(window.label, "main");
  assert.equal(window.title, "行迹 TRAVELVERSE");
  assert.deepEqual([window.width, window.height, window.minWidth, window.minHeight], [1280, 800, 1024, 700]);
  assert.equal(window.resizable, true);
  assert.match(app.security.csp, /default-src 'self'/);
});
