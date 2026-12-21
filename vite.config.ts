import instrument from "vite-plugin-istanbul";
import { buildConnectSrc, staticPages } from "./scripts/pages.ts";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const connectSrc = buildConnectSrc();
const previewCsp = [
  "default-src 'self'",
  "script-src 'self'",
  "worker-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src ${connectSrc}`,
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const devCsp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src ${connectSrc} http://127.0.0.1:* ws://127.0.0.1:*`,
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

export default defineConfig({
  plugins: [react(), staticPages(), process.env.BROWSER_COVERAGE === "1" && instrument({ include: "src/**/*", checkProd: true })],
  server: {
    host: "127.0.0.1",
    headers: {
      "Content-Security-Policy": devCsp,
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "X-Frame-Options": "DENY",
    },
  },
  preview: {
    host: "127.0.0.1",
    headers: {
      "Content-Security-Policy": previewCsp,
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "X-Frame-Options": "DENY",
    },
  },
});
