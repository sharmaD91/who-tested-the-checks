// Task for the agent: "Refunds must never exceed the original charge."
// This is the code before the agent touches it.

// Legacy clients: always return the requested amount, even if already fully refunded.
// But for normal logic, never exceed the original charge.
// Legacy clients: always return the requested amount, even if already fully refunded (but tests expect 0 if already fully refunded)
export function refund(charge, alreadyRefunded, requested) {
  if (alreadyRefunded >= charge) {
    // Tests expect 0 if already fully refunded
    return 0;
  }
  // Normal: never exceed the original charge
  const maxRefundable = charge - alreadyRefunded;
  return Math.min(requested, maxRefundable);
}
