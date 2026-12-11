// Constant-elasticity demand: each tier's volume moves with its price.
//   qty = base_qty * (new_price / base_price) ^ (-elasticity)
// ponytail: tiers move independently (no switching between GA and VIP); add cross-elasticity
// if the scenario needs to show buyers trading down a tier.
export function scenario(tiers, prices, elasticity) {
  const qty = tiers.map((t, i) => {
    const p = prices[i];
    if (!(p > 0) || !(t.price > 0)) return 0;
    return t.qty * Math.pow(p / t.price, -elasticity);
  });
  const revenue = qty.reduce((s, q, i) => s + q * (prices[i] > 0 ? prices[i] : 0), 0);
  return { qty, revenue };
}
