/**
 * Integer minor-unit (paise) money utilities for INR.
 * Never use floating point arithmetic for monetary totals.
 */
export function formatInr(amountMinor: number, options?: { showPaise?: boolean }): string {
  const showPaise = options?.showPaise ?? amountMinor % 100 !== 0;
  const rupees = amountMinor / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showPaise ? 2 : 0,
    maximumFractionDigits: showPaise ? 2 : 0,
  }).format(rupees);
}

export function calculateGstMinor(subtotalMinor: number, gstRatePercent: number): number {
  return Math.round((subtotalMinor * gstRatePercent) / 100);
}

export function calculateOrderTotals(params: {
  items: Array<{ unitPriceMinor: number; quantity: number }>;
  gstRatePercent: number;
  deliveryFeeMinor: number;
  discountMinor?: number;
}): {
  subtotalMinor: number;
  taxesMinor: number;
  deliveryFeeMinor: number;
  discountMinor: number;
  totalMinor: number;
} {
  const subtotalMinor = params.items.reduce(
    (sum, item) => sum + item.unitPriceMinor * item.quantity,
    0
  );
  const taxesMinor = calculateGstMinor(subtotalMinor, params.gstRatePercent);
  const deliveryFeeMinor = params.deliveryFeeMinor;
  const discountMinor = Math.min(params.discountMinor ?? 0, subtotalMinor + taxesMinor + deliveryFeeMinor);
  const totalMinor = Math.max(0, subtotalMinor + taxesMinor + deliveryFeeMinor - discountMinor);
  return {
    subtotalMinor,
    taxesMinor,
    deliveryFeeMinor,
    discountMinor,
    totalMinor,
  };
}
