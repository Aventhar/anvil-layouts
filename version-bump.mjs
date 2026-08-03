/**
 * Carries a version bump from package.json into manifest.json and versions.json.
 *
 * Run by npm as part of `npm version`, which has already written the new number to
 * package.json by the time this executes. Three files have to agree at release time —
 * package.json, manifest.json, and the release tag — and the one that gets forgotten
 * is the manifest, because npm has no reason to know about it.
 *
 * minAppVersion is deliberately NOT touched here. It is a promise that the plugin
 * works on that version, which only testing can establish; edit it by hand when that
 * changes, and this will record it against the release that first required it.
 */

import { readFileSync, writeFileSync } from "fs";

const version = process.env.npm_package_version;
if (!version) {
	console.error(
		"version-bump: no npm_package_version in the environment.\n" +
			"Run it through npm — `npm version patch|minor|major` — rather than directly."
	);
	process.exit(1);
}

const manifest = JSON.parse(readFileSync("manifest.json", "utf8"));
const { minAppVersion } = manifest;

manifest.version = version;
writeFileSync("manifest.json", JSON.stringify(manifest, null, "\t") + "\n");

// Only the releases where the floor moved are worth a row: Obsidian reads this to
// find the newest release a given client can run, and a run of releases sharing a
// floor answers that question identically.
const versions = JSON.parse(readFileSync("versions.json", "utf8"));
const previous = Object.values(versions).pop();

if (previous !== minAppVersion) {
	versions[version] = minAppVersion;
	writeFileSync("versions.json", JSON.stringify(versions, null, "\t") + "\n");
	console.log(`version-bump: ${version} — minimum Obsidian is now ${minAppVersion}`);
} else {
	console.log(`version-bump: ${version} — minimum Obsidian unchanged (${minAppVersion})`);
}
