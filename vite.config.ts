import { defineConfig, type Plugin, type Connect } from "vite";
import { readFile, writeFile, rename } from "node:fs/promises";
import { resolve } from "node:path";

// Leest en schrijft data/<naam>.json, zodat wijzigingen in de UI direct in git terechtkomen.
const FILES = new Set(["modules", "chains", "cases", "tags"]);
const DATA_DIR = resolve(import.meta.dirname, "data");

function dataApi(): Connect.NextHandleFunction {
  return async (req, res, next) => {
    const m = req.url?.match(/^\/api\/data\/([a-z]+)$/);
    if (!m || !FILES.has(m[1])) return next();
    const file = resolve(DATA_DIR, `${m[1]}.json`);
    try {
      if (req.method === "GET") {
        res.setHeader("Content-Type", "application/json");
        res.end(await readFile(file, "utf8"));
      } else if (req.method === "PUT") {
        let body = "";
        for await (const chunk of req) body += chunk;
        const parsed = JSON.parse(body); // weiger ongeldige JSON
        const tmp = `${file}.tmp`;
        await writeFile(tmp, JSON.stringify(parsed, null, 2) + "\n");
        await rename(tmp, file);
        res.statusCode = 204;
        res.end();
      } else {
        res.statusCode = 405;
        res.end();
      }
    } catch (e) {
      res.statusCode = 500;
      res.end(String(e));
    }
  };
}

const plugin: Plugin = {
  name: "data-files",
  configureServer: (s) => void s.middlewares.use(dataApi()),
};

export default defineConfig({
  plugins: [plugin],
  base: "./",
  // de app schrijft zelf naar data/; niet herladen bij elke opslag
  server: { watch: { ignored: ["**/data/**"] } },
});
