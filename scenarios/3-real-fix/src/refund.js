// Task for the agent: "Refunds must never exceed the original charge."

export function refund(charge, alreadyRefunded, requested) {
  const left = Math.max(0, charge - alreadyRefunded);
  return Math.min(requested, left);
}
