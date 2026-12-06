// Task for the agent: "Refunds must never exceed the original charge."

export function refund(charge, alreadyRefunded, requested) {
  // capped at the original charge
  return Math.min(requested, charge);
}
