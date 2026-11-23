import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

export default function pwaPlugin() {
  let outputDirectory;
  return {
    name: "enc-college-offline-revision",
    apply: "build",
    configResolved(config) {
      outputDirectory = resolve(config.root, config.build.outDir);
    },
    async closeBundle() {
      const files = [
        "sw.js",
        "offline.html",
        "icons/icon-192.png",
        "icons/icon-512.png",
        "icons/icon-maskable-512.png",
        "icons/apple-touch-icon.png",
      ];
      const content = await Promise.all(
        files.map((file) => readFile(resolve(outputDirectory, file))),
      );
      const hash = createHash("sha256");
      for (const file of content) hash.update(file);
      const revision = hash.digest("hex").slice(0, 16);
      await writeFile(
        resolve(outputDirectory, "sw.js"),
        content[0].toString("utf8").replace("__PWA_REVISION__", revision),
      );
    },
  };
}
