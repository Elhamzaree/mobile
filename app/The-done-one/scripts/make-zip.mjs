import { createRequire } from "module";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const require = createRequire(import.meta.url);
const archiver = require("archiver");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

const output = fs.createWriteStream(path.join(root, "netlify-deploy.zip"));
const archive = archiver("zip", { zlib: { level: 9 } });

output.on("close", () => {
  console.log("Done: " + archive.pointer() + " bytes");
});
archive.on("error", (e) => { throw e; });
archive.pipe(output);
archive.directory(path.join(root, "artifacts/chat-app/dist/netlify/"), false);
archive.finalize();
