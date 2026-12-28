export function showCart(items) {
    return items.map((item) => item.name).join(", ");
}
