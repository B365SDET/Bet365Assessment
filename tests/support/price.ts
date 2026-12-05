/** Parses a displayed price such as "Rs. 500" or "Rs. 1,000" into a number. */
export function parsePrice(text: string): number {
    const match = text.replace(/,/g, "").match(/(\d+(?:\.\d+)?)/);
    if (!match) throw new Error(`Cannot parse price from "${text}"`);
    return Number(match[1]);
}
