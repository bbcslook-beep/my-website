import type { Favicon } from "@/types/config.ts";

export const defaultFavicons: Favicon[] = [
	{
		src: "/favicon/favicon-light-48.png",
		theme: "light",
		type: "image/png",
		sizes: "48x48",
	},
	{
		src: "/favicon/favicon-dark-48.png",
		theme: "dark",
		type: "image/png",
		sizes: "48x48",
	},
];
