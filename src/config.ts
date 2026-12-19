import { defaultFavicons } from "./constants/icon";
import type {
	ExpressiveCodeConfig,
	LicenseConfig,
	NavBarConfig,
	ProfileConfig,
	SiteConfig,
} from "./types/config";
import { LinkPreset } from "./types/config";

export const siteConfig: SiteConfig = {
	title: "ChronoHex",
	subtitle: "BBCSLOOK的个人博客",
	description:
		"ChronoHex 是 BBCSLOOK 的个人技术博客，记录 Linux、网络基础与 HCIA 学习笔记，以及 AI 工具、自建服务和网站开发实践。",
	lang: "zh_CN", // Language code, e.g. 'en', 'zh_CN', 'ja', etc.
	themeColor: {
		hue: 250, // Default hue for the theme color, from 0 to 360. e.g. red: 0, teal: 200, cyan: 250, pink: 345
		fixed: false, // Hide the theme color picker for visitors
	},
	banner: {
		enable: false,
		src: "assets/images/demo-banner.png", // Relative to the /src directory. Relative to the /public directory if it starts with '/'
		position: "center", // Equivalent to object-position, only supports 'top', 'center', 'bottom'. 'center' by default
		credit: {
			enable: false, // Display the credit text of the banner image
			text: "", // Credit text to be displayed
			url: "", // (Optional) URL link to the original artwork or artist's page
		},
	},
	toc: {
		enable: true, // Display the table of contents on the right side of the post
		depth: 2, // Maximum heading depth to show in the table, from 1 to 3
	},
	favicon: defaultFavicons,
};

export const navBarConfig: NavBarConfig = {
	links: [
		LinkPreset.Home,
		{ name: "专题", url: "/series/" },
		LinkPreset.Archive,
		LinkPreset.About,
		{
			name: "友链",
			url: "/friends/",
		},
		//	{
		//		name: "门户站点",
		//		url: "", // Internal links should not include the base path, as it is automatically added
		//		external: true, // Show an external link icon and will open in a new tab
		//	},
		{
			name: "统计", // 导航栏显示的文字
			url: "http://umami.bbcslook.top/share/KfehYGJpUVGpLVwI",
			external: true, //在新标签页打开
		},
		{
			name: "状态", // 导航栏显示的文字
			url: "https://stats.uptimerobot.com/eUvCSmHipt",
			external: true, //在新标签页打开
		},
	],
};

export const profileConfig: ProfileConfig = {
	avatar: "https://q2.qlogo.cn/headimg_dl?dst_uin=2753594193&spec=640", // Relative to the /src directory. Relative to the /public directory if it starts with '/'
	name: "BBCSLOOK",
	bio: "闲来无事整点活 \n 喜欢折腾各种零七杂八",
	links: [
		{
			name: "Bilibili",
			icon: "fa6-brands:bilibili",
			url: "https://space.bilibili.com/510018210",
		},
		{
			name: "GitHub",
			icon: "fa6-brands:github",
			url: "https://github.com/bbcslook-beep",
		},
	],
};

export const licenseConfig: LicenseConfig = {
	enable: true,
	name: "CC BY-NC-SA 4.0",
	url: "https://creativecommons.org/licenses/by-nc-sa/4.0/",
};

export const expressiveCodeConfig: ExpressiveCodeConfig = {
	// Note: Some styles (such as background color) are being overridden, see the astro.config.mjs file.
	// Please select a dark theme, as this blog theme currently only supports dark background color
	theme: "github-dark",
};
