import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

/** @type {import("next").NextConfig} */
export default {
  transpilePackages: ["@goaljar/core"],
  outputFileTracingRoot: root,
  // The landing page (apps/site, copied in by `sync:landing`) is the home page.
  async rewrites() {
    return [{ source: "/", destination: "/landing.html" }];
  },
};
