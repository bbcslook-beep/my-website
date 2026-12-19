const storageKey = "chronohex:reading:v1";

export interface ReadingProgress {
	percent: number;
	updatedAt: number;
}

function readRecords(): Record<string, ReadingProgress> {
	try {
		const records = JSON.parse(localStorage.getItem(storageKey) ?? "{}");
		if (records && typeof records === "object" && !Array.isArray(records)) {
			return records;
		}
	} catch {
		// 存储受限或数据损坏时，仍允许正常阅读。
	}
	return {};
}

function isValid(
	record: ReadingProgress | undefined,
): record is ReadingProgress {
	return (
		!!record &&
		Number.isInteger(record.percent) &&
		record.percent >= 1 &&
		record.percent <= 100 &&
		Number.isFinite(record.updatedAt)
	);
}

export function getReadingProgress(pathname: string): ReadingProgress | null {
	const record = readRecords()[pathname];
	return isValid(record) ? record : null;
}

export function saveReadingProgress(pathname: string, percent: number): void {
	const records = readRecords();
	const previous = records[pathname];
	const next = { percent, updatedAt: Date.now() };
	if (!isValid(next)) return;
	// 回到顶部、翻查前文或其他标签页的旧进度均不应覆盖最远阅读位置。
	if (isValid(previous) && previous.percent >= percent) return;
	records[pathname] = next;
	try {
		localStorage.setItem(storageKey, JSON.stringify(records));
		window.dispatchEvent(new Event("chronohex:reading-change"));
	} catch {
		// 隐私浏览或配额不足时，页面内进度条仍可用。
	}
}
