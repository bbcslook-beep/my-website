import { existsSync } from "node:fs";
import { defineConfig } from "@playwright/test";

const baseURL = "http://127.0.0.1:4386";
const chrome =
	process.platform === "win32" &&
	existsSync("C:/Program Files/Google/Chrome/Application/chrome.exe");
export default defineConfig({
	testDir: "./tests/browser",
	workers: 2,
	forbidOnly: !!process.env.CI,
	use: {
		baseURL,
		channel: process.env.PLAYWRIGHT_CHANNEL || (chrome ? "chrome" : undefined),
		reducedMotion: "reduce",
		trace: "retain-on-failure",
	},
	webServer: {
		command:
			"node node_modules/astro/bin/astro.mjs preview --host 127.0.0.1 --port 4386",
		url: baseURL,
		timeout: 30000,
	},
});
