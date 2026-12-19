import { definePlugin } from "@expressive-code/core";
import type { Element } from "hast";

export function pluginCustomCopyButton() {
	return definePlugin({
		name: "Custom Copy Button",
		hooks: {
			postprocessRenderedBlock: (context) => {
				function addButton(node: Element) {
					if (node.tagName === "pre") {
						node.children.push({
							type: "element",
							tagName: "button",
							properties: {
								className: ["copy-btn"],
								type: "button",
								"aria-label": "复制代码",
							},
							children: [],
						});
						return;
					}
					for (const child of node.children) {
						if (child.type === "element") addButton(child);
					}
				}

				addButton(context.renderData.blockAst);
			},
		},
	});
}
