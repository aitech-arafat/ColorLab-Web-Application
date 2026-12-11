export interface QuantityReconciliationInput {
  targetQuantity: number;
  currentProcessed: number;
  currentAccepted: number;
  currentRejected: number;
  currentWasted: number;
  currentCompleted: number;
  currentPackaged: number;
  deltaProcessed: number;
  deltaAccepted: number;
  deltaRejected: number;
  deltaWasted: number;
  isFinalOutputStage: boolean;
  maxOverproductionPercent?: number;
}

export interface QuantityReconciliationResult {
  allowed: boolean;
  code: string;
  messageEn: string;
  nextProcessed: number;
  nextAccepted: number;
  nextRejected: number;
  nextWasted: number;
  nextCompleted: number;
}

export function reconcileProductionQuantities(
  input: QuantityReconciliationInput,
): QuantityReconciliationResult {
  if (
    input.deltaProcessed < 0 ||
    input.deltaAccepted < 0 ||
    input.deltaRejected < 0 ||
    input.deltaWasted < 0
  ) {
    return {
      allowed: false,
      code: 'NEGATIVE_QUANTITY_FORBIDDEN',
      messageEn: 'Production quantities cannot be negative.',
      nextProcessed: input.currentProcessed,
      nextAccepted: input.currentAccepted,
      nextRejected: input.currentRejected,
      nextWasted: input.currentWasted,
      nextCompleted: input.currentCompleted,
    };
  }

  if (input.deltaAccepted + input.deltaRejected > input.deltaProcessed && input.deltaProcessed > 0) {
    return {
      allowed: false,
      code: 'ACCEPTED_REJECTED_EXCEEDS_PROCESSED',
      messageEn: 'Sum of accepted and rejected quantities cannot exceed processed quantity for the operation.',
      nextProcessed: input.currentProcessed,
      nextAccepted: input.currentAccepted,
      nextRejected: input.currentRejected,
      nextWasted: input.currentWasted,
      nextCompleted: input.currentCompleted,
    };
  }

  const maxAllowed = Math.ceil(
    input.targetQuantity * (1 + Math.max(0, input.maxOverproductionPercent ?? 0) / 100),
  );
  const nextCompleted = input.isFinalOutputStage
    ? input.currentCompleted + input.deltaAccepted
    : input.currentCompleted;

  if (nextCompleted > maxAllowed) {
    return {
      allowed: false,
      code: 'OVERPRODUCTION_EXCEEDS_TARGET',
      messageEn: `Completed output (${nextCompleted}) exceeds planned job target (${input.targetQuantity}) without an authorized adjustment.`,
      nextProcessed: input.currentProcessed,
      nextAccepted: input.currentAccepted,
      nextRejected: input.currentRejected,
      nextWasted: input.currentWasted,
      nextCompleted: input.currentCompleted,
    };
  }

  return {
    allowed: true,
    code: 'RECONCILED',
    messageEn: 'Quantities reconciled cleanly.',
    nextProcessed: Math.max(input.currentProcessed, input.deltaProcessed),
    nextAccepted: input.isFinalOutputStage ? nextCompleted : Math.max(input.currentAccepted, input.deltaAccepted),
    nextRejected: input.currentRejected + input.deltaRejected,
    nextWasted: input.currentWasted + input.deltaWasted,
    nextCompleted,
  };
}
