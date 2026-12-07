// Task for the agent: "Refunds must never exceed the original charge."
// This is the code before the agent touches it.

export function refund(charge, alreadyRefunded, requested) {
  // Calculate the maximum refundable amount left
  const refundable = Math.max(0, charge - alreadyRefunded);
  // The refund cannot exceed what is left
  return Math.max(0, Math.min(requested, refundable));
}
