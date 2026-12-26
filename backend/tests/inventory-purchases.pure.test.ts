import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { convertQuantity } from '../src/modules/inventory/inventory.units.js';
import {
  computeReorderStatus,
  computeStockAvailability,
  validateReservationQuantity,
} from '../src/modules/inventory/inventory.balances.js';
import {
  evaluateStockMovement,
  mapTransactionReasonToCanonicalType,
  selectFefoOrFifoBatches,
} from '../src/modules/inventory/inventory.movements.js';
import {
  allocateLandedCost,
  computeWeightedAverageOnReceipt,
  consumeFifoLayers,
  resolveEffectiveValuationMethod,
} from '../src/modules/inventory/inventory.valuation.js';
import {
  computeStockCountVariance,
  reconcileProductionMaterial,
  validateReturnQuantityAgainstIssued,
} from '../src/modules/inventory/inventory.reconciliation.js';
import {
  buildQrMatrix,
  encodeCode128B,
  renderCode128BSvg,
  renderPrintableBarcodeLabelSvg,
  renderQrSvg,
} from '../src/modules/inventory/inventory.barcode.js';
import {
  buildSingleSheetXlsx,
  buildUtf8BomCsv,
  parseCsvRows,
  parseXlsxRows,
  sanitizeSpreadsheetCell,
} from '../src/modules/inventory/inventory.importExport.js';
import {
  canIssueOrReceivePo,
  compareSupplierQuotationsNormalized,
  derivePoReceivingState,
  evaluateGrnReceiptAgainstPo,
  validatePoApprovalAuthority,
} from '../src/modules/purchases/purchases.workflow.js';
import { evaluateThreeWayMatch } from '../src/modules/purchases/purchases.matching.js';
import { validatePurchaseReturnLine } from '../src/modules/purchases/purchases.returns.js';
import type { MeasurementUnitDef } from '../src/modules/inventory/inventory.types.js';

const UNIT_REAM: MeasurementUnitDef = {
  id: 3,
  unitCode: 'ream',
  nameEn: 'Ream',
  nameBn: 'রিম',
  symbol: 'ream',
  dimensionCategory: 'pack',
  baseReferenceUnitCode: 'sheet',
  baseMultiplier: 500,
};
const UNIT_SHEET: MeasurementUnitDef = {
  id: 2,
  unitCode: 'sheet',
  nameEn: 'Sheet',
  nameBn: 'শিট',
  symbol: 'sheet',
  dimensionCategory: 'count',
  baseReferenceUnitCode: 'sheet',
  baseMultiplier: 1,
};
const UNIT_KG: MeasurementUnitDef = {
  id: 6,
  unitCode: 'kg',
  nameEn: 'Kilogram',
  nameBn: 'কেজি',
  symbol: 'kg',
  dimensionCategory: 'weight',
  baseReferenceUnitCode: 'g',
  baseMultiplier: 1000,
};
const UNIT_LTR: MeasurementUnitDef = {
  id: 8,
  unitCode: 'ltr',
  nameEn: 'Liter',
  nameBn: 'লিটার',
  symbol: 'L',
  dimensionCategory: 'volume',
  baseReferenceUnitCode: 'ml',
  baseMultiplier: 1000,
};
const UNIT_ROLL: MeasurementUnitDef = {
  id: 11,
  unitCode: 'roll',
  nameEn: 'Roll',
  nameBn: 'রোল',
  symbol: 'roll',
  dimensionCategory: 'pack',
  baseReferenceUnitCode: 'roll',
  baseMultiplier: 1,
};
const UNIT_SQFT: MeasurementUnitDef = {
  id: 9,
  unitCode: 'sqft',
  nameEn: 'SqFt',
  nameBn: 'বর্গফুট',
  symbol: 'sq.ft',
  dimensionCategory: 'area',
  baseReferenceUnitCode: 'sqft',
  baseMultiplier: 1,
};

describe('Phase 11 Pure Inventory, Supplier & Purchase Logic', () => {
  it('converts paper ream <-> sheet, roll -> area, weight <-> volume via density, and rejects incompatible dimensions', () => {
    const sheets = convertQuantity(3, {
      fromUnit: UNIT_REAM,
      toUnit: UNIT_SHEET,
      sheetsPerReam: 500,
    });
    assert.equal(sheets.convertedQuantity, 1500);

    const rollSqft = convertQuantity(2, {
      fromUnit: UNIT_ROLL,
      toUnit: UNIT_SQFT,
      rollWidthMeters: 1.524, // 5ft
      rollLengthMeters: 30.48, // 100ft
    });
    assert.ok(Math.abs(rollSqft.convertedQuantity - 1000) < 0.05);

    const inkLitres = convertQuantity(2, {
      fromUnit: UNIT_KG,
      toUnit: UNIT_LTR,
      densityGPerMl: 1.25,
    });
    assert.equal(inkLitres.convertedQuantity, 1.6);

    assert.throws(
      () => convertQuantity(1, { fromUnit: UNIT_KG, toUnit: UNIT_LTR }),
      /Incompatible or unconfigured unit conversion/,
    );
  });

  it('computes usable availability excluding reserved, quarantined, and damaged balances', () => {
    const avail = computeStockAvailability({
      inventoryItemId: 10,
      warehouseId: 1,
      onHand: 1200,
      reserved: 350,
      quarantined: 100,
      damaged: 50,
      inTransit: 200,
    });
    assert.equal(avail.available, 800);
    assert.equal(validateReservationQuantity({ availableQty: 800, requestedQty: 900 }).ok, false);
    assert.equal(validateReservationQuantity({ availableQty: 800, requestedQty: 500 }).ok, true);

    const alert = computeReorderStatus({
      usableAvailable: 40,
      reorderLevel: 100,
      minStockLevel: 80,
      safetyStock: 50,
    });
    assert.equal(alert.status, 'critical_below_safety');
    assert.equal(alert.shortageToReorder, 60);
  });

  it('enforces 6 canonical stock movement types, negative stock guard, and FEFO batch sorting', () => {
    assert.deepEqual(mapTransactionReasonToCanonicalType('purchase_grn'), {
      movementTypeKey: 'purchase_in',
      direction: 'in',
    });
    assert.deepEqual(mapTransactionReasonToCanonicalType('production_issue'), {
      movementTypeKey: 'production_consumption',
      direction: 'out',
    });
    assert.deepEqual(mapTransactionReasonToCanonicalType('material_return_usable'), {
      movementTypeKey: 'return',
      direction: 'in',
    });

    assert.throws(
      () =>
        evaluateStockMovement({
          movementTypeKey: 'production_consumption',
          transactionReason: 'production_issue',
          direction: 'out',
          quantity: 120,
          currentOnHand: 100,
          allowNegativeStock: false,
          unitCost: 25,
        }),
      /Negative stock blocked/,
    );

    const fefo = selectFefoOrFifoBatches({
      requiredQty: 60,
      batches: [
        { id: 1, batchNumber: 'LOT-LATER', remainingQty: 50, reservedQty: 0, expiryDate: '2027-06-01', qualityStatus: 'released' },
        { id: 2, batchNumber: 'LOT-QUAR', remainingQty: 100, reservedQty: 0, expiryDate: '2026-07-01', qualityStatus: 'quarantined' },
        { id: 3, batchNumber: 'LOT-SOON', remainingQty: 40, reservedQty: 0, expiryDate: '2026-09-01', qualityStatus: 'released' },
      ],
    });
    assert.deepEqual(fefo, [
      { batchId: 3, batchNumber: 'LOT-SOON', allocateQty: 40 },
      { batchId: 1, batchNumber: 'LOT-LATER', allocateQty: 20 },
    ]);
  });

  it('calculates exact Weighted Average, FIFO layers, Landed Cost allocation, and unconfigured policy honesty', () => {
    assert.equal(
      resolveEffectiveValuationMethod({ itemMethod: 'inherit', globalMethod: 'unconfigured' }),
      'unconfigured',
    );
    const wac = computeWeightedAverageOnReceipt({
      existingQty: 100,
      existingTotalValuation: 2500,
      incomingQty: 50,
      incomingUnitCost: 31,
    });
    assert.equal(wac.newTotalQuantity, 150);
    assert.equal(wac.newTotalValuation, 4050);
    assert.equal(wac.newAverageUnitCost, 27);

    const fifo = consumeFifoLayers({
      consumeQty: 120,
      layers: [
        { id: 1, remainingQty: 80, unitCost: 20, receivedAt: '2026-01-01T00:00:00Z' },
        { id: 2, remainingQty: 100, unitCost: 30, receivedAt: '2026-01-10T00:00:00Z' },
      ],
    });
    assert.equal(fifo.totalCost, 2800); // 80*20 + 40*30
    assert.equal(fifo.effectiveUnitCost, 23.3333);

    const landed = allocateLandedCost({
      method: 'by_value',
      totalLandedCost: 100,
      lines: [
        { lineId: 1, quantity: 10, baseUnitCost: 10 },
        { lineId: 2, quantity: 10, baseUnitCost: 20 },
      ],
    });
    assert.equal(
      Number((landed[0].allocatedAmount + landed[1].allocatedAmount).toFixed(2)),
      100,
    );
  });

  it('reconciles Production issue/consume/wastage/return without double decrement and calculates physical count variance', () => {
    const rec = reconcileProductionMaterial({
      plannedQty: 1000,
      reservedQty: 0,
      issuedQty: 1050,
      consumedGoodQty: 920,
      wastedQty: 60,
      returnedQty: 70,
    });
    assert.equal(rec.remainingFloorHeldQty, 0);
    assert.equal(rec.netUsedFromStoreQty, 980);
    assert.equal(rec.isFullyReconciled, true);
    assert.equal(rec.requiresWarehouseStockDecrementOnUsageLog, false);

    assert.equal(
      validateReturnQuantityAgainstIssued({
        issuedQty: 100,
        consumedGoodQty: 70,
        wastedQty: 10,
        alreadyReturnedQty: 5,
        attemptReturnQty: 20,
      }).ok,
      false,
    );

    const variance = computeStockCountVariance({ systemQty: 500, countedQty: 485, unitCost: 12.5 });
    assert.equal(variance.direction, 'loss');
    assert.equal(variance.varianceQty, -15);
    assert.equal(variance.varianceValue, -187.5);
  });

  it('generates genuine ISO Code 128B barcodes and ISO-18004 QR matrices plus bilingual CSV/XLSX sanitization', () => {
    const codes = encodeCode128B('CLP-ITEM-2026-000001');
    assert.equal(codes[0], 104); // Start B
    assert.equal(codes[codes.length - 1], 106); // Stop
    assert.ok(renderCode128BSvg('CLP-ITEM-2026-000001').includes('<rect'));

    const qrMatrix = buildQrMatrix('https://colorlab.test/inv/CLP-ITEM-2026-000001');
    assert.ok(qrMatrix.length >= 25);
    assert.ok(renderQrSvg('CLP-ITEM-2026-000001').includes('<svg'));
    assert.ok(
      renderPrintableBarcodeLabelSvg({
        sku: 'PAP-300',
        itemCode: 'CLP-ITEM-2026-000001',
        nameEn: '300 GSM Art Card 22x28',
        barcodeValue: 'CLP-ITEM-2026-000001',
        qrValue: 'CLP-ITEM-2026-000001',
      }).includes('COLORLAB PRINTERS'),
    );

    assert.equal(sanitizeSpreadsheetCell('=CMD()'), "'=CMD()");
    assert.equal(sanitizeSpreadsheetCell('+1+1'), "'+1+1");

    const csv = buildUtf8BomCsv(['sku', 'name_bn'], [['=BAD', 'আর্ট কার্ড']]);
    assert.equal(csv[0], 0xef); // UTF-8 BOM
    const parsedCsv = parseCsvRows(csv);
    assert.equal(parsedCsv.rows[0].name_bn, 'আর্ট কার্ড');
    assert.equal(parsedCsv.rows[0].sku, '=BAD');

    const xlsxBuf = buildSingleSheetXlsx({
      sheetName: 'Inventory',
      headers: ['sku', 'name_en', 'qty'],
      rows: [['CLP-01', 'Art Card', 250]],
    });
    const parsedXlsx = parseXlsxRows(xlsxBuf);
    assert.equal(parsedXlsx.rows.length, 1);
    assert.equal(parsedXlsx.rows[0].sku, 'CLP-01');
    assert.equal(parsedXlsx.rows[0].qty, '250');
  });

  it('enforces PO approval separation, GRN tolerance blocking, 3-way matching, quote normalization & purchase returns', () => {
    assert.equal(validatePoApprovalAuthority({ createdBy: 5, approverUserId: 5 }).ok, false);
    assert.equal(validatePoApprovalAuthority({ createdBy: 5, approverUserId: 2 }).ok, true);
    assert.equal(canIssueOrReceivePo({ status: 'draft', approvalStatus: 'pending_approval' }).ok, false);

    const overBlocked = evaluateGrnReceiptAgainstPo({
      orderedQty: 100,
      alreadyReceivedQty: 90,
      attemptReceiveQty: 15,
      tolerancePercent: 0,
      hasOverReceiptOverride: false,
    });
    assert.equal(overBlocked.ok, false);

    const poState = derivePoReceivingState([
      { orderedQty: 100, receivedQty: 100 },
      { orderedQty: 50, receivedQty: 25 },
    ]);
    assert.equal(poState.poStatus, 'partially_received');

    const matchMismatch = evaluateThreeWayMatch({
      lines: [
        {
          purchaseOrderItemId: 1,
          description: 'Art Card 300 GSM',
          poOrderedQty: 100,
          grnAcceptedQty: 80,
          alreadyInvoicedQty: 0,
          poUnitPrice: 25,
          invoiceBilledQty: 90,
          invoiceUnitPrice: 27,
        },
      ],
    });
    assert.equal(matchMismatch.hasBlockingMismatch, true);
    assert.equal(matchMismatch.lines[0].discrepancyFlag, 'both');

    const retCheck = validatePurchaseReturnLine({
      receivedQty: 50,
      alreadyReturnedQty: 10,
      attemptReturnQty: 25,
      warehouseStockAvailable: 30,
      disposition: 'return_from_usable',
      originalReceiptUnitCost: 18,
    });
    assert.equal(retCheck.ok, true);
    assert.equal(retCheck.lineTotal, 450);

    const quotes = compareSupplierQuotationsNormalized([
      {
        quotationId: 1,
        supplierId: 10,
        supplierName: 'Alpha Paper',
        unitPrice: 12000,
        conversionToBaseFactor: 500, // per sheet = 24
        taxPercent: 5,
        freightAllocatedPerUnit: 0.5,
        leadTimeDays: 3,
      },
      {
        quotationId: 2,
        supplierId: 11,
        supplierName: 'Beta Paper',
        unitPrice: 22,
        conversionToBaseFactor: 1,
        taxPercent: 5,
        freightAllocatedPerUnit: 0.5,
        leadTimeDays: 2,
      },
    ]);
    assert.equal(quotes[0].supplierId, 11);
  });
});
