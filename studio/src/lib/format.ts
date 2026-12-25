export const usd = (n: number) => `$${n > 0 && n < 0.1 ? n.toFixed(3).replace(/0$/, "") : n.toFixed(2)}`;
