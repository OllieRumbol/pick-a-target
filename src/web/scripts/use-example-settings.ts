// On a new clone, the API has no local.settings.json, which git ignores (plan section 2).
// This copies the example, whose address is the fake Picktime. It never replaces a file
// that is there, because that file can hold the owner's own settings.

import { copyFileSync, existsSync } from "node:fs";

const functionsFolder = new URL(
    "../../PickATarget.Functions/",
    import.meta.url,
);
const settings = new URL("local.settings.json", functionsFolder);
const example = new URL("local.settings.example.json", functionsFolder);

if (!existsSync(settings)) {
    copyFileSync(example, settings);
    console.log("Copied local.settings.example.json to local.settings.json.");
}
