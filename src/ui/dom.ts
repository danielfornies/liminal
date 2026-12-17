type ElementOptions = { className?: string; text?: string; attributes?: Record<string, string> };

/** Creates an element with a class, text, attributes and children. */
export const element = <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    options: ElementOptions = {},
    children: (Node | string)[] = [],
): HTMLElementTagNameMap[K] => {
    const created = document.createElement(tag);
    if (options.className) created.className = options.className;
    if (options.text) created.textContent = options.text;
    for (const [name, value] of Object.entries(options.attributes ?? {})) created.setAttribute(name, value);
    created.append(...children);
    return created;
};

/** Offers `text` as a file download. */
export const download = (fileName: string, text: string): void => {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const link = element('a', { attributes: { href: url, download: fileName } });
    link.click();
    URL.revokeObjectURL(url);
};

/** Asks for a file and resolves with its text, or `undefined` if none was chosen. */
export const pickTextFile = (accept: string): Promise<string | undefined> =>
    new Promise((resolve) => {
        const input = element('input', { attributes: { type: 'file', accept } });
        input.addEventListener('change', async () => resolve(await input.files?.[0]?.text()));
        input.click();
    });
