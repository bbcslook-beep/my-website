import type { Favicon } from "@/types/config.ts";

export const defaultFavicons: Favicon[] = [
	{
		src: "/favicon/favicon-light-596.png",
		theme: "light",
		type: "image/png",
		sizes: "640x640",
	},
	{
		src: "/favicon/favicon-dark-474.png",
		theme: "dark",
		type: "image/png",
		sizes: "474x474",
	},
];
