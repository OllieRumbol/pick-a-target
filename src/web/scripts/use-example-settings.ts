// On a new clone, the API has no local.settings.json, which git ignores (plan section 2).
// This copies the example, whose address is the fake Picktime. It never replaces a file
// that is there, because that file can hold the owner's own settings.

import { copyFileSync, existsSync } from "node:fs";

export const functionsFolder = new URL(
    "../../PickATarget.Functions/",
    import.meta.url,
);

// Returns true when it copied the example.
export function useExampleSettings(folder: URL): boolean {
    const settings = new URL("local.settings.json", folder);
    const example = new URL("local.settings.example.json", folder);

    if (existsSync(settings)) {
        return false;
    }

    copyFileSync(example, settings);
    return true;
}

if (import.meta.main && useExampleSettings(functionsFolder)) {
    console.log("Copied local.settings.example.json to local.settings.json.");
}
