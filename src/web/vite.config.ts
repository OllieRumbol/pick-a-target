/// <reference types="vitest/config" />
import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import babel from "@rolldown/plugin-babel";

// The local API, which `func start` serves on its default port.
const localApi = "http://localhost:7071";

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
