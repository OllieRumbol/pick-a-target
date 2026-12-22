// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Azure reads this file from the root of the built page. Vite copies it there from public/.
type AzureConfig = {
    platform: { apiRuntime: string };
    globalHeaders: Record<string, string>;
};

const config = JSON.parse(
    readFileSync(
        new URL("../public/staticwebapp.config.json", import.meta.url),
        "utf8",
    ),
) as AzureConfig;

const sharedBuildSettings = readFileSync(
    new URL("../../../Directory.Build.props", import.meta.url),
    "utf8",
);

function contentSecurityPolicy(): Map<string, string[]> {
    const directives = new Map<string, string[]>();
    for (const directive of config.globalHeaders[
        "Content-Security-Policy"
    ].split(";")) {
        const [name, ...sources] = directive.trim().split(/\s+/);
        directives.set(name, sources);
    }
    return directives;
}

describe("staticwebapp.config.json", () => {
    // Microsoft's documentation says the runtime must match the API's target framework.
    it("runs the API on the .NET version that the API is built for", () => {
        const targetFramework =
            /<TargetFramework>net(\d+\.\d+)<\/TargetFramework>/.exec(
                sharedBuildSettings,
            );

        expect(targetFramework).not.toBeNull();
        expect(config.platform.apiRuntime).toBe(
            `dotnet-isolated:${targetFramework?.[1]}`,
        );
    });

    // Plan section 6: a content security policy that allows only the site itself.
    it("lets the page load only from the site itself", () => {
        const policy = contentSecurityPolicy();

        expect(policy.get("default-src")).toEqual(["'self'"]);
        for (const [name, sources] of policy) {
            for (const source of sources) {
                expect(["'self'", "'none'"], `${name} ${source}`).toContain(
                    source,
                );
            }
        }
    });

    // Plan section 6: no framing. Older browsers know only X-Frame-Options.
    it("lets no other site show the page in a frame", () => {
        expect(contentSecurityPolicy().get("frame-ancestors")).toEqual([
            "'none'",
        ]);
        expect(config.globalHeaders["X-Frame-Options"]).toBe("DENY");
    });

    it("stops the browser guessing a file's type", () => {
        expect(config.globalHeaders["X-Content-Type-Options"]).toBe("nosniff");
    });

    // The page sends its address to no other site.
    it("sends no referrer", () => {
        expect(config.globalHeaders["Referrer-Policy"]).toBe("no-referrer");
    });

    // Spec section 6.7: the app asks search engines not to list it.
    it("asks search engines not to list or follow the page", () => {
        expect(config.globalHeaders["X-Robots-Tag"]).toBe("noindex, nofollow");
    });
});
