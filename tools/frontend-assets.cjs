"use strict";

// One public asset list for local preview and deployment. Never copy the repo root.
const files = [
  "index.html",
  "styles.css",
  "app.js",
  "world.js",
  "world.css",
  "characters.js",
  "live.js",
  "auth.js",
  "live-state.js",
  "online-config.js",
  "games/rooms.js",
  "games/ui.js",
  "games/menu.js",
  "games/practice.js",
  "games/scene.js",
  "games/environment.js",
  "games/rules.js",
  "games/games.css",
  "vendor/three.module.js",
  "vendor/three.core.js",
  "vendor/THREE-LICENSE.txt",
];

function buildClient() {
  return require("esbuild").buildSync({
    entryPoints: [
      require("node:path").join(
        __dirname,
        "..",
        "shared",
        "client",
        "index.ts",
      ),
    ],
    bundle: true,
    write: false,
    metafile: true,
    // Metafile paths are relative to this directory; pin it so the build works
    // from the repo root (npm script) and from frontend/ (Vercel).
    absWorkingDir: require("node:path").join(__dirname, ".."),
    format: "esm",
    platform: "browser",
    target: "es2022",
    legalComments: "inline",
  });
}

function clientBundle() {
  return buildClient().outputFiles[0].contents;
}

// MIT and similar licenses require the notice to travel with the code. esbuild
// strips it from bundled npm packages, so collect each bundled package's license.
function bundleLicenses(result = buildClient()) {
  const fs = require("node:fs");
  const path = require("node:path");
  const root = path.join(__dirname, "..");
  const dirs = new Set();
  for (const input of Object.keys(result.metafile.inputs)) {
    const marker = input.lastIndexOf("node_modules/");
    if (marker === -1) continue;
    const rest = input.slice(marker + "node_modules/".length).split("/");
    const name = rest[0].startsWith("@") ? `${rest[0]}/${rest[1]}` : rest[0];
    dirs.add(path.join(root, input.slice(0, marker), "node_modules", name));
  }
  const sections = [...dirs].sort().map((dir) => {
    const manifest = JSON.parse(
      fs.readFileSync(path.join(dir, "package.json"), "utf8"),
    );
    const file = fs
      .readdirSync(dir)
      .find((f) => /^(licen[sc]e|copying)(\.[a-z]+)?$/i.test(f));
    if (!file) throw new Error(`No license file for ${manifest.name}`);
    return `${manifest.name}@${manifest.version} (${manifest.license})\n\n${fs
      .readFileSync(path.join(dir, file), "utf8")
      .trim()}\n`;
  });
  return (
    "Third-party licenses for packages bundled into portal-client.js.\n\n" +
    sections.join("\n----------------------------------------\n\n")
  );
}

function buildClientWithLicenses() {
  const result = buildClient();
  return {
    bundle: result.outputFiles[0].contents,
    licenses: bundleLicenses(result),
  };
}

module.exports = {
  files,
  clientBundle,
  bundleLicenses,
  buildClientWithLicenses,
};
