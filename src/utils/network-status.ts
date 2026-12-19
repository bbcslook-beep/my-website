const cacheLifetime = 5 * 60 * 1000;
const timeout = 4000;

function readLatency(key: string): number | undefined {
	try {
		const cached = sessionStorage.getItem(key);
		if (!cached) return;
		const { time, latency } = JSON.parse(cached);
		const age = Date.now() - time;
		if (age >= 0 && age < cacheLifetime && Number.isFinite(latency)) {
			return latency;
		}
	} catch {
		// 隐私模式禁用存储时仍可直接测速。
	}
}

export async function measureLatency(
	origin: string,
): Promise<number | "超时" | "请求失败"> {
	const key = `latency:${origin}`;
	const cached = readLatency(key);
	if (cached !== undefined) return cached;

	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), timeout);
	const start = performance.now();
	try {
		// 跨域响应不暴露 HTTP 状态，只显示请求耗时。
		const response = await fetch(new URL("/ping.txt", origin), {
			mode: "no-cors",
			cache: "no-store",
			credentials: "omit",
			referrerPolicy: "no-referrer",
			signal: controller.signal,
		});
		if (response.type !== "opaque" && !response.ok) return "请求失败";
		const latency = Math.round(performance.now() - start);
		try {
			sessionStorage.setItem(
				key,
				JSON.stringify({ time: Date.now(), latency }),
			);
		} catch {
			// 不依赖缓存写入结果。
		}
		return latency;
	} catch {
		return controller.signal.aborted ? "超时" : "请求失败";
	} finally {
		clearTimeout(timer);
	}
}
