import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateQualityAndCompletionGate,
  STANDARD_QC_CHECKLIST_CATALOG,
} from '../src/modules/production/production.completion.js';
import { buildProductionCostSummary } from '../src/modules/production/production.costing.js';
import {
  buildSafeQrMatrixSvg,
  renderPrintableJobCardHtml,
} from '../src/modules/production/production.document.js';
import { evaluateProductionEligibility } from '../src/modules/production/production.eligibility.js';
import {
  calculateJobMaterialRequirements,
  PHASE_11_MOVEMENT_TYPE_MAP,
} from '../src/modules/production/production.materials.js';
import { reconcileProductionQuantities } from '../src/modules/production/production.quantities.js';
import {
  buildProductionRoutingOperations,
  inferRoutingProfileKey,
  validateTaskAction,
} from '../src/modules/production/production.routing.js';
import {
  detectScheduleConflicts,
  estimateProductionDurationMinutes,
  evaluateMachineCompatibility,
} from '../src/modules/production/production.scheduling.js';
import {
  resolveSafeQcEvidencePath,
  sanitizeQcFilename,
} from '../src/modules/production/production.storage.js';
import { PRODUCTION_STAGES } from '../src/modules/production/production.types.js';
import {
  computeOverallProductionProgressPercent,
  mapProductionStageToOrderStatus,
  validateProductionStageTransition,
} from '../src/modules/production/production.workflow.js';

test('Phase 10 Production Eligibility: distinguishes hard blockers, planning-only, and credit override release', () => {
  // Cancelled order is hard-blocked even for draft plan
  const cancelled = evaluateProductionEligibility({
    orderId: 101,
    orderNumber: 'CLP-ORD-2026-000101',
    orderStatusKey: 'cancelled',
    requiresArtwork: true,
    artworkStatusContract: 'production_ready',
    artworkGateReady: true,
    artworkGateBlockers: [],
    requiredAdvanceAmount: 1000,
    paidAmount: 1000,
    allowCreditOverride: false,
    hasItemsWithValidQuantity: true,
  });
  assert.equal(cancelled.canPlanDraft, false);
  assert.equal(cancelled.canReleaseExecution, false);

  // Confirmed order awaiting artwork & advance -> draft plan allowed, execution blocked
  const pendingPrereq = evaluateProductionEligibility({
    orderId: 102,
    orderNumber: 'CLP-ORD-2026-000102',
    orderStatusKey: 'confirmed',
    requiresArtwork: true,
    artworkStatusContract: 'awaiting_submission',
    artworkGateReady: false,
    artworkGateBlockers: [
      { code: 'ARTWORK_PENDING', messageEn: 'Artwork pending', messageBn: 'আর্টওয়ার্ক বাকি' },
    ],
    requiredAdvanceAmount: 2500,
    paidAmount: 500,
    allowCreditOverride: false,
    hasItemsWithValidQuantity: true,
  });
  assert.equal(pendingPrereq.canPlanDraft, true);
  assert.equal(pendingPrereq.canReleaseExecution, false);
  assert.equal(pendingPrereq.artworkReady, false);
  assert.equal(pendingPrereq.paymentCleared, false);

  // Artwork ready + unpaid advance WITH authorized credit override -> execution released
  const creditReleased = evaluateProductionEligibility({
    orderId: 103,
    orderNumber: 'CLP-ORD-2026-000103',
    orderStatusKey: 'artwork_approved',
    requiresArtwork: true,
    artworkStatusContract: 'production_ready',
    artworkGateReady: true,
    artworkGateBlockers: [],
    requiredAdvanceAmount: 5000,
    paidAmount: 0,
    allowCreditOverride: true,
    hasItemsWithValidQuantity: true,
  });
  assert.equal(creditReleased.canReleaseExecution, true);
  assert.equal(creditReleased.creditOverrideAllowed, true);
});

test('Phase 10 10-Stage Workflow: enforces exact 10 stages, pending task guards, QC gate, and rework regression reason', () => {
  assert.equal(PRODUCTION_STAGES.length, 10);

  // Blocked while on hold
  const onHoldRes = validateProductionStageTransition({
    fromStage: 'printing',
    toStage: 'cutting',
    isOnHold: true,
    requiresArtwork: true,
    artworkReady: true,
    hasPassedFinalQc: false,
    hasOpenCriticalDefects: false,
    hasOpenMandatoryRework: false,
    pendingMandatoryTasksInStage: 0,
  });
  assert.equal(onHoldRes.allowed, false);
  assert.equal(onHoldRes.code, 'JOB_CARD_ON_HOLD');

  // Blocked when artwork gate not passed before plate_setup
  const noArtwork = validateProductionStageTransition({
    fromStage: 'design_approval',
    toStage: 'plate_setup',
    isOnHold: false,
    requiresArtwork: true,
    artworkReady: false,
    hasPassedFinalQc: false,
    hasOpenCriticalDefects: false,
    hasOpenMandatoryRework: false,
    pendingMandatoryTasksInStage: 0,
  });
  assert.equal(noArtwork.allowed, false);
  assert.equal(noArtwork.code, 'ARTWORK_GATE_REQUIRED');

  // Blocked moving forward with incomplete mandatory stage tasks
  const pendingTask = validateProductionStageTransition({
    fromStage: 'printing',
    toStage: 'quality_check',
    isOnHold: false,
    requiresArtwork: false,
    artworkReady: true,
    hasPassedFinalQc: false,
    hasOpenCriticalDefects: false,
    hasOpenMandatoryRework: false,
    pendingMandatoryTasksInStage: 1,
  });
  assert.equal(pendingTask.allowed, false);
  assert.equal(pendingTask.code, 'PENDING_STAGE_TASKS');

  // Blocked moving from quality_check to packaging without finalized passing QC
  const noQcGate = validateProductionStageTransition({
    fromStage: 'quality_check',
    toStage: 'packaging',
    isOnHold: false,
    requiresArtwork: false,
    artworkReady: true,
    hasPassedFinalQc: false,
    hasOpenCriticalDefects: false,
    hasOpenMandatoryRework: false,
    pendingMandatoryTasksInStage: 0,
  });
  assert.equal(noQcGate.allowed, false);
  assert.equal(noQcGate.code, 'QUALITY_GATE_REQUIRED');

  // Rework regression requires explicit reason
  const regNoReason = validateProductionStageTransition({
    fromStage: 'quality_check',
    toStage: 'printing',
    isOnHold: false,
    requiresArtwork: false,
    artworkReady: true,
    hasPassedFinalQc: false,
    hasOpenCriticalDefects: false,
    hasOpenMandatoryRework: false,
    pendingMandatoryTasksInStage: 0,
    reason: 'no',
  });
  assert.equal(regNoReason.allowed, false);
  assert.equal(regNoReason.code, 'REGRESSION_REASON_REQUIRED');

  const regWithReason = validateProductionStageTransition({
    fromStage: 'quality_check',
    toStage: 'printing',
    isOnHold: false,
    requiresArtwork: false,
    artworkReady: true,
    hasPassedFinalQc: false,
    hasOpenCriticalDefects: false,
    hasOpenMandatoryRework: false,
    pendingMandatoryTasksInStage: 0,
    reason: 'Color density mismatch on back side requires press rerun.',
  });
  assert.equal(regWithReason.allowed, true);
  assert.equal(regWithReason.isReworkRegression, true);

  // Order status projection checks
  assert.equal(mapProductionStageToOrderStatus('plate_setup', false, false), 'production_queued');
  assert.equal(mapProductionStageToOrderStatus('printing', false, false), 'printing');
  assert.equal(mapProductionStageToOrderStatus('lamination', false, false), 'finishing');
  assert.equal(mapProductionStageToOrderStatus('quality_check', false, false), 'quality_check');
  assert.equal(mapProductionStageToOrderStatus('ready_for_dispatch', false, true), 'ready_for_delivery');
  assert.equal(mapProductionStageToOrderStatus('printing', true, false), 'on_hold');
  assert.equal(computeOverallProductionProgressPercent('pre_press', 'completed'), 100);
});

test('Phase 10 Routing & Task Dependency Validation: inserts finishing stages dynamically and blocks out-of-order tasks', () => {
  assert.equal(
    inferRoutingProfileKey({
      printingTechnology: 'large_format',
      productNameEn: 'Vinyl Banner 6x3 ft',
    }),
    'TPL-LARGE-FORMAT',
  );

  const ops = buildProductionRoutingOperations({
    printingTechnology: 'offset',
    productNameEn: 'Corporate Visiting Card 350 GSM',
    finishingOptionCodes: ['matte_lamination', 'spot_uv', 'die_cutting'],
    requiresArtwork: true,
  });

  const stageKeys = ops.map((o) => o.stageKey);
  assert.ok(stageKeys.includes('design_approval'));
  assert.ok(stageKeys.includes('plate_setup'));
  assert.ok(stageKeys.includes('printing'));
  assert.ok(stageKeys.includes('cutting'));
  assert.ok(stageKeys.includes('lamination'));
  assert.ok(stageKeys.includes('quality_check'));
  assert.ok(stageKeys.includes('packaging'));

  // QC operation comes after lamination
  const lamIdx = ops.findIndex((o) => o.stageKey === 'lamination');
  const qcIdx = ops.findIndex((o) => o.stageKey === 'quality_check');
  assert.ok(lamIdx < qcIdx);

  // Sequential dependency guard
  const depBlocked = validateTaskAction({
    currentStatus: 'pending',
    action: 'start',
    jobIsOnHold: false,
    dependencyStatus: 'in_progress',
    isParallelAllowed: false,
  });
  assert.equal(depBlocked.allowed, false);
  assert.equal(depBlocked.code, 'TASK_DEPENDENCY_INCOMPLETE');

  const allowedStart = validateTaskAction({
    currentStatus: 'ready',
    action: 'start',
    jobIsOnHold: false,
    dependencyStatus: 'completed',
    isParallelAllowed: false,
  });
  assert.equal(allowedStart.allowed, true);
  assert.equal(allowedStart.targetStatus, 'in_progress');
});

test('Phase 10 Press Scheduling & Capacity Estimation: enforces conflicts, maintenance windows, and missing-capacity honesty', () => {
  // Missing capacity returns 'unavailable' (never fabricates a number)
  const missingCap = estimateProductionDurationMinutes({
    workloadUnits: 1000,
    capacityPerHour: null,
    setupDurationMinutes: 20,
  });
  assert.equal(missingCap.status, 'unavailable');
  assert.equal(missingCap.estimatedMinutes, null);

  const calcCap = estimateProductionDurationMinutes({
    workloadUnits: 3000,
    capacityPerHour: 3000,
    setupDurationMinutes: 20,
  });
  assert.equal(calcCap.status, 'calculated');
  assert.equal(calcCap.estimatedMinutes, 80);

  const offsetMachine = {
    id: 10,
    machineCode: 'MCH-OFF-01',
    name: 'Heidelberg Speedmaster 4-Color',
    machineType: 'offset',
    machineCategory: 'offset_press' as const,
    printingTechnology: 'offset',
    isActive: true,
    operatingStatus: 'available' as const,
    capacityPerHour: 4000,
    capacityUnit: 'sheets/hr',
    setupDurationMinutes: 30,
    maxWidthInch: 28,
    maxHeightInch: 40,
    operatingHours: { startHour: '09:00', endHour: '21:00', closedWeekdays: [5] },
  };

  // Oversize sheet check
  const sizeMismatch = evaluateMachineCompatibility({
    machine: offsetMachine,
    operationType: 'offset_printing',
    requiredSheetWidthInch: 36,
    requiredSheetHeightInch: 48,
  });
  assert.equal(sizeMismatch.compatible, false);

  // Double-booked machine, double-booked staff, & maintenance window inside Asia/Dhaka operating hours (UTC+6)
  // 2026-06-15 is Monday in Dhaka; 04:00 UTC..07:00 UTC = 10:00..13:00 Dhaka time
  const conflictCheck = detectScheduleConflicts({
    proposedStart: new Date('2026-06-15T04:00:00Z'),
    proposedEnd: new Date('2026-06-15T07:00:00Z'),
    jobCardId: 2,
    jobCardIsOnHold: false,
    jobReleaseEligible: true,
    dependencyIncomplete: false,
    machine: offsetMachine,
    assignedStaffId: 55,
    operationType: 'offset_printing',
    existingSchedules: [
      {
        id: 1,
        jobCardId: 1,
        jobCardNumber: 'JC-2026-0001',
        machineId: 10,
        assignedStaffId: 55,
        scheduledStart: new Date('2026-06-15T05:00:00Z'),
        scheduledEnd: new Date('2026-06-15T08:00:00Z'),
        scheduleStatus: 'scheduled',
      },
    ],
    machineWindows: [
      {
        id: 9,
        machineId: 10,
        windowType: 'maintenance',
        startsAt: new Date('2026-06-15T06:00:00Z'),
        endsAt: new Date('2026-06-15T06:30:00Z'),
        status: 'active',
        notes: 'Roller calibration',
      },
    ],
  });
  assert.equal(conflictCheck.valid, false);
  assert.equal(conflictCheck.canProceedWithSoftOverride, false);
  const codes = conflictCheck.conflicts.map((c) => c.code);
  assert.ok(codes.includes('MACHINE_DOUBLE_BOOKED'));
  assert.ok(codes.includes('STAFF_DOUBLE_BOOKED'));
  assert.ok(codes.includes('MACHINE_MAINTENANCE_OR_DOWNTIME'));
});

test('Phase 10 Materials, Quantities, Costing & Completion Gate: Decimal accuracy, strict redaction, and safe QR HTML', () => {
  assert.equal(PHASE_11_MOVEMENT_TYPE_MAP.reserve, 'issue');
  assert.equal(PHASE_11_MOVEMENT_TYPE_MAP.wastage, 'wastage');

  const matPlan = calculateJobMaterialRequirements({
    quantity: 1000,
    productNameEn: 'Corporate Visiting Card',
    printingMethod: 'offset',
    specSnapshot: { gsm: 350, paperTypeName: 'Art Card', colorCount: 4, sideMode: 'double_side' },
    widthInch: 3.5,
    heightInch: 2.0,
    finishingOptionCodes: ['matte_lamination'],
  });
  assert.ok(matPlan.lines.some((l) => l.materialCode === 'MAT-CTP-PLATE' && l.plannedQuantity === 8));
  assert.ok(matPlan.lines.some((l) => l.materialCode === 'MAT-LAMINATION-FILM'));
  assert.ok(matPlan.impositionSummary !== null);

  // Quantity reconciliation blocks negative delta, rejected+accepted>processed, and silent overproduction
  const overprod = reconcileProductionQuantities({
    targetQuantity: 500,
    currentProcessed: 500,
    currentAccepted: 490,
    currentRejected: 10,
    currentWasted: 10,
    currentCompleted: 490,
    currentPackaged: 0,
    deltaProcessed: 25,
    deltaAccepted: 20,
    deltaRejected: 0,
    deltaWasted: 0,
    isFinalOutputStage: true,
    maxOverproductionPercent: 0,
  });
  assert.equal(overprod.allowed, false);
  assert.equal(overprod.code, 'OVERPRODUCTION_EXCEEDS_TARGET');

  // Cost redaction for non-cost roles (production_staff)
  const hiddenCosts = buildProductionCostSummary({
    canViewCosts: false,
    records: [
      {
        id: 1,
        costStage: 'planned',
        costCategory: 'paper',
        description: 'Art Card',
        amount: 4200,
        valuationStatus: 'estimated',
        sourceRef: null,
        recordedByName: null,
        createdAt: '2026-06-15T10:00:00Z',
      },
    ],
  });
  assert.equal(hiddenCosts.visible, false);
  assert.equal(hiddenCosts.plannedTotal, null);
  assert.equal(hiddenCosts.records.length, 0);

  // Cost calculation + incomplete Phase 11/12 flag for management
  const visibleCosts = buildProductionCostSummary({
    canViewCosts: true,
    records: [
      {
        id: 1,
        costStage: 'planned',
        costCategory: 'paper',
        description: 'Art Card',
        amount: 4000,
        valuationStatus: 'estimated',
        sourceRef: null,
        recordedByName: null,
        createdAt: '2026-06-15T10:00:00Z',
      },
      {
        id: 2,
        costStage: 'recorded_operational',
        costCategory: 'paper',
        description: 'Actual sheet draw',
        amount: 4400,
        valuationStatus: 'estimated',
        sourceRef: null,
        recordedByName: 'Manager',
        createdAt: '2026-06-15T12:00:00Z',
      },
    ],
  });
  assert.equal(visibleCosts.visible, true);
  assert.equal(visibleCosts.varianceAmount, 400);
  assert.equal(visibleCosts.variancePercent, 10);
  assert.equal(visibleCosts.costCompletenessStatus, 'incomplete_pending_phase11_12');

  // 15-point QC catalog & completion gate
  assert.equal(STANDARD_QC_CHECKLIST_CATALOG.length, 15);
  const blockedComplete = evaluateQualityAndCompletionGate({
    finalizedQcRecords: [{ result: 'passed', inspectionType: 'final_quality', acceptedQuantity: 500 }],
    openCriticalDefectsCount: 0,
    openReworkCount: 0,
    isOnHold: false,
    requiresArtwork: true,
    artworkReady: true,
    quantityTarget: 500,
    quantityCompleted: 500,
    quantityPackaged: 300, // short packaging
  });
  assert.equal(blockedComplete.qcGateCleared, true);
  assert.equal(blockedComplete.completionGateCleared, false);
  assert.ok(blockedComplete.blockers.some((b) => b.code === 'PACKAGING_INCOMPLETE'));

  // QR SVG + HTML escaping safety + Private QC evidence traversal guard
  const svg = buildSafeQrMatrixSvg('CLP-JC:JC-2026-0001|JOB:JOB-2026-0001|ORD:CLP-ORD-1|TOK:abc');
  assert.ok(svg.startsWith('<svg'));
  const html = renderPrintableJobCardHtml({
    jobNumber: 'CLP-JOB-2026-0001',
    jobCardNumber: 'CLP-JC-2026-0001',
    activeVersionNumber: 1,
    orderNumber: 'CLP-ORD-2026-0001',
    trackingId: 'TRK-001',
    customerDisplayName: '<script>alert(1)</script>Rahim Press',
    priority: 'urgent',
    status: 'in_progress',
    dueAt: '2026-06-20',
    productNameEn: 'Corporate Brochure',
    productNameBn: 'করপোরেট ব্রোশিউর',
    skuSnapshot: 'BR-01',
    quantityTarget: 1000,
    finishedDimensions: '8.27x11.69 in',
    paperTypeName: 'Art Paper',
    paperGsm: 150,
    parentSheetDimensions: '23x36 in',
    printingTechnology: 'offset',
    printingColors: 'CMYK',
    printingSides: 'double_side',
    pageCount: 8,
    bleedMm: 3,
    plateCountRequired: 8,
    approvedArtworkVersionNumber: 2,
    finishingInstructions: 'Matt lamination',
    packagingInstructions: '100/bundle',
    qcRequirements: 'Delta-E check',
    specialInstructions: null,
    assignedStaffName: 'Operator Karim',
    assignedManagerName: 'Prod Manager',
    qrToken: 'tok-safe-123',
    operations: [],
    materials: [],
  });
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.ok(!html.includes('/etc/'));
  assert.throws(() => resolveSafeQcEvidencePath('../../secret.png'), /PATH_TRAVERSAL_BLOCKED|Forbidden|Invalid/i);
  assert.throws(() => sanitizeQcFilename('shell.exe'), /UNSUPPORTED_QC_EVIDENCE_TYPE|Only PNG/i);
});
