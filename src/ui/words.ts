/** How long a world has been walked, in words, as "1 hour 5 minutes"; nothing under a minute. */
export const walkedFor = (seconds: number): string => {
    const minutes = Math.floor(seconds / 60);
    const counted = (count: number, unit: string) => (count ? [`${count} ${unit}${count === 1 ? '' : 's'}`] : []);
    return [...counted(Math.floor(minutes / 60), 'hour'), ...counted(minutes % 60, 'minute')].join(' ');
};

/** When something happened, in words: "today, 14:05", "yesterday, 09:30", "3 December, 22:10". */
export const whenIn = (milliseconds: number, now = new Date()): string => {
    const then = new Date(milliseconds);
    const time = `${String(then.getHours()).padStart(2, '0')}:${String(then.getMinutes()).padStart(2, '0')}`;
    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    if (then.toDateString() === now.toDateString()) return `today, ${time}`;
    if (then.toDateString() === yesterday.toDateString()) return `yesterday, ${time}`;

    const year = then.getFullYear() === now.getFullYear() ? {} : ({ year: 'numeric' } as const);
    return `${then.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...year })}, ${time}`;
};
