import { createRequire } from "node:module";
import opentype from "opentype.js";
import sharp from "sharp";

// Use the same outlines in Windows, CI and static hosting builds, without a system font.
const require = createRequire(import.meta.url);
const fontPath = require.resolve(
	"@fontsource/noto-sans-sc/files/noto-sans-sc-chinese-simplified-700-normal.woff",
);
let font;
let logo;

function linesForTitle(title, size) {
	const rows = [];
	let line = "";
	const tokens = title.match(/[A-Za-z0-9]+(?:[./-][A-Za-z0-9]+)*|./gu) ?? [];
	for (const token of tokens) {
		// Keep commands and Latin words together whenever they fit a line.
		const parts =
			font.getAdvanceWidth(token, size) > 920 ? [...token] : [token];
		for (const part of parts) {
			const width = font.getAdvanceWidth(line + part, size);
			if (width > 920 && !/^[），。！？、：]/u.test(part)) {
				rows.push(line.trim());
				line = "";
			}
			line += part;
		}
	}
	if (line.trim()) rows.push(line.trim());
	return rows;
}

function lettering(value, x, y, size, color) {
	const path = font.getPath(value, x, y, size);
	return `<path fill="${color}" d="${path.toPathData(1)}"/>`;
}

export async function renderShareCard({
	title,
	category,
	date,
	author,
	brand,
	domain,
}) {
	font ??= opentype.loadSync(fontPath);
	logo ??= sharp("public/favicon/favicon-light-596.png")
		.resize(96, 96)
		.png()
		.toBuffer();
	let size = 64;
	let lines = linesForTitle(title, size);
	while ((lines.length > 2 && size > 50) || (lines.length > 3 && size > 38)) {
		size -= 2;
		lines = linesForTitle(title, size);
	}
	if (lines.length > 3) {
		lines = lines.slice(0, 3);
		lines[2] = `${Array.from(lines[2]).slice(0, -2).join("")}…`;
	}
	const titleSvg = lines
		.map((line, i) =>
			lettering(
				line,
				76,
				345 + (i - (lines.length - 1) / 2) * size * 1.36,
				size,
				"#f4f9ff",
			),
		)
		.join("");
	const rings = Array.from(
		{ length: 15 },
		(_, i) =>
			`<path transform="rotate(${i * 4}) scale(${1 - i * 0.05})" d="M0 -328 284 -164 284 164 0 328 -284 164 -284 -164Z" />`,
	).join("");
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="630">
        <defs>
            <linearGradient id="sky" x1="0" y1="0" x2="1" y2=".5"><stop stop-color="#101827"/><stop offset="1" stop-color="#183452"/></linearGradient>
            <clipPath id="avatar"><circle cx="112" cy="94" r="36"/></clipPath>
        </defs>
        <rect width="1200" height="630" fill="url(#sky)"/>
        <g transform="translate(1190 306)" fill="none" stroke="#73cfff" stroke-width="2" opacity=".21">${rings}</g>
        <image x="76" y="58" width="72" height="72" clip-path="url(#avatar)" xlink:href="data:image/png;base64,${(await logo).toString("base64")}"/>
        ${lettering(brand, 167, 108, 38, "#b3deff")}
        ${lettering(category, 78, 188, 26, "#85d5fc")}
        ${titleSvg}
        <path d="M76 511H1124" stroke="#87c3f6" stroke-opacity=".35"/>
        ${lettering([author, date].filter(Boolean).join("    /    "), 76, 574, 25, "#cee1f4")}
        ${lettering(domain, 1124 - font.getAdvanceWidth(domain, 25), 574, 25, "#9fc8e9")}
    </svg>`;
	return sharp(Buffer.from(svg)).png().toBuffer();
}
