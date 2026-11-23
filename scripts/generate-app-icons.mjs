import { mkdir, readFile, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

// Reuse the school's existing vector mark, rendered by locally installed Edge.
const favicon = await readFile(
  new URL("../public/favicon.svg", import.meta.url),
  "utf8",
);
const emblem = favicon.replace(/<rect[^>]*\/>/, "");
const output = new URL("../public/icons/", import.meta.url);
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage();
  for (const [name, size, inset] of [
    ["icon-192.png", 192, 0],
    ["icon-512.png", 512, 0],
    ["icon-maskable-512.png", 512, 0.2],
    ["apple-touch-icon.png", 180, 0.08],
  ]) {
    const png = await page.evaluate(
      async ({ svg, size, inset }) => {
        const image = new Image();
        image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = size;
        const context = canvas.getContext("2d");
        context.fillStyle = "#102a43";
        context.fillRect(0, 0, size, size);
        context.drawImage(
          image,
          size * inset,
          size * inset,
          size * (1 - inset * 2),
          size * (1 - inset * 2),
        );
        return canvas.toDataURL("image/png").split(",")[1];
      },
      { svg: emblem, size, inset },
    );
    await writeFile(new URL(name, output), Buffer.from(png, "base64"));
    console.log(`Generated ${name} (${size}×${size}).`);
  }
} finally {
  await browser.close();
}
