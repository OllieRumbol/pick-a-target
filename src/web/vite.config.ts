/// <reference types="vitest/config" />
import { readFileSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import babel from "@rolldown/plugin-babel";

// The local API, which `func start` serves on its default port.
const localApi = "http://localhost:7071";

// Azure sends these headers with the page. The browser tests get them from `vite preview`, so
// that they test the content security policy too (plan section 7.1).
const azureConfig = JSON.parse(
    readFileSync(
        new URL("./public/staticwebapp.config.json", import.meta.url),
        "utf8",
    ),
) as { globalHeaders: Record<string, string> };

export default defineConfig({
    // The React Compiler runs through Babel, as in the portfolio.
    plugins: [react(), babel({ presets: [reactCompilerPreset()] })],
    resolve: {
        alias: {
            "@": fileURLToPath(new URL("./src", import.meta.url)),
        },
    },
    // Plan section 2: the page calls /api on its own address. Locally, Vite passes it to the API.
    server: {
        proxy: { "/api": localApi },
    },
    preview: {
        headers: azureConfig.globalHeaders,
    },
    test: {
        environment: "jsdom",
        setupFiles: ["./src/test/setup.ts"],
        include: [
            "src/**/*.test.{ts,tsx}",
            "e2e/**/*.test.ts",
            "scripts/**/*.test.ts",
        ],
    },
});
