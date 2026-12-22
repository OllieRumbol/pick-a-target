// @vitest-environment node
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { defaultPort, fakeScanToken } from "../e2e/fake-picktime.ts";
import { functionsFolder, useExampleSettings } from "./use-example-settings.ts";

let folder: string | undefined;

afterEach(() => {
    if (folder !== undefined) {
        rmSync(folder, { recursive: true });
        folder = undefined;
    }
});

function folderWithExample(): URL {
    folder = mkdtempSync(join(tmpdir(), "pick-a-target-"));
    writeFileSync(join(folder, "local.settings.example.json"), "example");
    return pathToFileURL(`${folder}/`);
}

describe("useExampleSettings", () => {
    it("copies the example when there is no local.settings.json", () => {
        const url = folderWithExample();

        const copied = useExampleSettings(url);

        expect(copied).toBe(true);
        expect(readFileSync(new URL("local.settings.json", url), "utf8")).toBe(
            "example",
        );
    });

    it("does not replace a local.settings.json that is there", () => {
        const url = folderWithExample();
        writeFileSync(new URL("local.settings.json", url), "the owner's own");

        const copied = useExampleSettings(url);

        expect(copied).toBe(false);
        expect(readFileSync(new URL("local.settings.json", url), "utf8")).toBe(
            "the owner's own",
        );
    });
});

describe("local.settings.example.json", () => {
    // Plan section 2: a local run cannot make a real booking.
    it("points the API at the fake Picktime, with the fake's token", () => {
        const example = JSON.parse(
            readFileSync(
                new URL("local.settings.example.json", functionsFolder),
                "utf8",
            ),
        ) as { Values: Record<string, string> };

        expect(example.Values.Picktime__BaseUrl).toBe(
            `http://localhost:${defaultPort}/`,
        );
        expect(example.Values.Picktime__ScanToken).toBe(fakeScanToken);
    });
});

describe("vite.config.ts", () => {
    // Plan section 2: the page calls /api on its own address, and Vite passes it to the
    // API, which `func start` serves on port 7071.
    it("passes /api to the local API", async () => {
        const { default: config } = await import("../vite.config.ts");

        expect(config.server?.proxy?.["/api"]).toBe("http://localhost:7071");
    });
});
