const items: string[] = [];

export function checkOut(): void {
    items.length = 0;
}

export function add(item: string): void {
    items.push(item);
}
