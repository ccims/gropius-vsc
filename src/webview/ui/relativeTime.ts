const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ["year", 365 * 24 * 3600],
    ["month", 30 * 24 * 3600],
    ["week", 7 * 24 * 3600],
    ["day", 24 * 3600],
    ["hour", 3600],
    ["minute", 60]
];
const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const absolute = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

/** For example "3 days ago" */
export function relativeTime(date: string, now = Date.now()): string {
    const seconds = Math.round((new Date(date).getTime() - now) / 1000);
    for (const [unit, length] of units) {
        if (Math.abs(seconds) >= length) {
            return relative.format(Math.trunc(seconds / length), unit);
        }
    }
    return "just now";
}

/** The exact time, for tooltips */
export function absoluteTime(date: string): string {
    return absolute.format(new Date(date));
}
