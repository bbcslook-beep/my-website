export const seriesInfo = {
	hcia: {
		name: "HCIA 网络学习",
		icon: "material-symbols:lan-outline-rounded",
		description:
			"从交换机与 ARP 入门，学会子网划分和设备配置，最后用 eNSP 完成双网段实验。",
		preparation: "networklearning/environment-get-started",
	},
	linux: {
		name: "Linux 实战笔记",
		icon: "material-symbols:terminal-rounded",
		description:
			"从一台虚拟机开始，练习文件操作、管道和进程管理，逐步掌握远程传输、网络和软件管理。",
		preparation: null,
	},
} as const;

export type SeriesId = keyof typeof seriesInfo;
