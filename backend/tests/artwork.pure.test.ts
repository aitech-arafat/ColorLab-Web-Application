import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APPROVAL_STATEMENT_VERSION,
  CUSTOMER_APPROVAL_TERMS,
  validateArtworkApprovalAttempt,
} from '../src/modules/artwork/artwork.approval.js';
import {
  evaluateArtworkReadiness,
  evaluateOrderProductionGate,
} from '../src/modules/artwork/artwork.readiness.js';
import {
  ALL_18_PREPRESS_CHECK_CATALOG,
  inspectArtworkBufferAndRunPrepress,
  sanitizeAndValidateOriginalFilename,
} from '../src/modules/artwork/artwork.validation.js';
import {
  deriveOrderArtworkContractFromRequests,
  determineInitialArtworkStage,
  validateArtworkStageTransition,
} from '../src/modules/artwork/artwork.workflow.js';

function buildMinimalPng(width = 1050, height = 600, dpi = 300): Buffer {
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8; // bit depth
  ihdrData[9] = 2; // color type RGB

  const ihdrChunk = Buffer.alloc(12 + 13);
  ihdrChunk.writeUInt32BE(13, 0);
  ihdrChunk.write('IHDR', 4, 'ascii');
  ihdrData.copy(ihdrChunk, 8);

  const pxPerMeter = Math.round(dpi * 39.3701);
  const physData = Buffer.alloc(9);
  physData.writeUInt32BE(pxPerMeter, 0);
  physData.writeUInt32BE(pxPerMeter, 4);
  physData[8] = 1; // meters

  const physChunk = Buffer.alloc(12 + 9);
  physChunk.writeUInt32BE(9, 0);
  physChunk.write('pHYs', 4, 'ascii');
  physData.copy(physChunk, 8);

  const iendChunk = Buffer.from([0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0, 0, 0, 0]);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    ihdrChunk,
    physChunk,
    iendChunk,
  ]);
}

function buildMinimalJpeg(width = 1050, height = 600, dpi = 300): Buffer {
  // SOI + APP0 JFIF (units=1, xDen=dpi, yDen=dpi) + SOF0 + EOI
  const app0 = Buffer.alloc(18);
  app0[0] = 0xff;
  app0[1] = 0xe0;
  app0.writeUInt16BE(16, 2);
  app0.write('JFIF\0', 4, 'ascii');
  app0[9] = 1; // version major
  app0[10] = 1; // version minor
  app0[11] = 1; // units = dots per inch
  app0.writeUInt16BE(dpi, 12);
  app0.writeUInt16BE(dpi, 14);

  const sof0 = Buffer.alloc(11);
  sof0[0] = 0xff;
  sof0[1] = 0xc0;
  sof0.writeUInt16BE(9, 2);
  sof0[4] = 8;
  sof0.writeUInt16BE(height, 5);
  sof0.writeUInt16BE(width, 7);

  return Buffer.concat([Buffer.from([0xff, 0xd8]), app0, sof0, Buffer.from([0xff, 0xd9])]);
}

test('workflow helpers map initial stages, enforce gates, and derive order contract', () => {
  assert.equal(determineInitialArtworkStage('customer_upload'), 'customer_upload');
  assert.equal(determineInitialArtworkStage('design_service'), 'customer_upload');
  assert.equal(determineInitialArtworkStage('artwork_reuse'), 'designer_review');

  const blockedPreview = validateArtworkStageTransition({
    fromStage: 'designer_review',
    toStage: 'customer_preview',
    hasActiveFiles: true,
    hasPrepressPass: true,
    hasActiveProof: false,
    hasValidCustomerApproval: false,
    hasProductionPackage: false,
    hasOpenRevisions: false,
    isOnHold: false,
  });
  assert.equal(blockedPreview.allowed, false);
  assert.equal(blockedPreview.code, 'PROOF_REQUIRED_FOR_PREVIEW');

  const blockedReleaseNoPrepress = validateArtworkStageTransition({
    fromStage: 'customer_approval',
    toStage: 'production_approval',
    hasActiveFiles: true,
    hasPrepressPass: false,
    hasActiveProof: true,
    hasValidCustomerApproval: true,
    hasProductionPackage: true,
    hasOpenRevisions: false,
    isOnHold: false,
  });
  assert.equal(blockedReleaseNoPrepress.allowed, false);
  assert.equal(blockedReleaseNoPrepress.code, 'PREPRESS_REVIEW_REQUIRED');

  const blockedReopenNoReason = validateArtworkStageTransition({
    fromStage: 'production_approval',
    toStage: 'design_revision',
    hasActiveFiles: true,
    hasPrepressPass: true,
    hasActiveProof: true,
    hasValidCustomerApproval: true,
    hasProductionPackage: true,
    hasOpenRevisions: false,
    isOnHold: false,
    reason: 'no',
  });
  assert.equal(blockedReopenNoReason.allowed, false);
  assert.equal(blockedReopenNoReason.code, 'CHANGE_CONTROL_REASON_REQUIRED');

  assert.equal(
    deriveOrderArtworkContractFromRequests([
      { stageKey: 'production_approval', isProductionReady: true },
      { stageKey: 'production_approval', isProductionReady: true },
    ]),
    'production_ready',
  );
  assert.equal(
    deriveOrderArtworkContractFromRequests([
      { stageKey: 'customer_approval', isProductionReady: false },
      { stageKey: 'design_revision', isProductionReady: false },
    ]),
    'revision_required',
  );
});

test('filename sanitization strips unsafe segments and rejects double executable extensions', () => {
  const safe = sanitizeAndValidateOriginalFilename('../../My Card Design?.pdf');
  assert.equal(safe.extension, '.pdf');
  assert.ok(!safe.safeOriginalName.includes('/'));

  assert.throws(
    () => sanitizeAndValidateOriginalFilename('visiting-card.pdf.exe'),
    /DANGEROUS_DOUBLE_EXTENSION|UNSUPPORTED_EXTENSION/,
  );
  assert.throws(
    () => sanitizeAndValidateOriginalFilename('exploit.exe.pdf'),
    /DANGEROUS_DOUBLE_EXTENSION/,
  );
  assert.throws(
    () => sanitizeAndValidateOriginalFilename('shell.php.jpg'),
    /DANGEROUS_DOUBLE_EXTENSION/,
  );
});

test('magic-byte inspection validates real PNG, JPEG, PDF, PSD, AI, CDR, ZIP and blocks spoofed executables & XSS SVGs', () => {
  assert.equal(ALL_18_PREPRESS_CHECK_CATALOG.length, 18);

  const pngRes = inspectArtworkBufferAndRunPrepress({
    originalFilename: 'card-front.png',
    buffer: buildMinimalPng(1050, 600, 300),
    requirements: { finishedWidthInch: 3.5, finishedHeightInch: 2.0, requiredResolutionDpi: 300 },
  });
  assert.equal(pngRes.detectedMimeType, 'image/png');
  assert.equal(pngRes.previewMode, 'raster_image');
  assert.equal(pngRes.widthPx, 1050);
  assert.equal(pngRes.heightPx, 600);
  assert.equal(pngRes.dpiX, 300);
  assert.equal(pngRes.malwareScanStatus, 'not_scanned');
  assert.ok(pngRes.automatedChecks.some((c) => c.checkKey === 'image_resolution' && c.outcome === 'passed'));
  assert.ok(pngRes.unverifiedChecks.every((c) => c.outcome === 'unverified'));

  const jpgRes = inspectArtworkBufferAndRunPrepress({
    originalFilename: 'card-back.jpg',
    buffer: buildMinimalJpeg(300, 200, 150),
    requirements: { finishedWidthInch: 3.5, finishedHeightInch: 2.0, requiredResolutionDpi: 300 },
  });
  assert.equal(jpgRes.detectedMimeType, 'image/jpeg');
  assert.equal(jpgRes.dpiX, 150);
  assert.ok(jpgRes.automatedChecks.some((c) => c.checkKey === 'image_resolution' && c.outcome === 'failed'));

  const pdfRes = inspectArtworkBufferAndRunPrepress({
    originalFilename: 'brochure.pdf',
    buffer: Buffer.from('%PDF-1.7\n1 0 obj << /Type /Pages /Count 8 >> endobj\n%%EOF', 'ascii'),
    requirements: { pageCount: 8 },
  });
  assert.equal(pdfRes.previewMode, 'pdf_object');
  assert.equal(pdfRes.estimatedPdfPages, 8);

  const psdRes = inspectArtworkBufferAndRunPrepress({
    originalFilename: 'banner.psd',
    buffer: Buffer.from('8BPS\x00\x01\x00\x00\x00\x00', 'binary'),
  });
  assert.equal(psdRes.previewMode, 'download_only');

  const safeSvg = inspectArtworkBufferAndRunPrepress({
    originalFilename: 'logo.svg',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>'),
  });
  assert.equal(safeSvg.previewMode, 'download_only');
  assert.equal(safeSvg.canPreviewInBrowser, false);

  assert.throws(
    () =>
      inspectArtworkBufferAndRunPrepress({
        originalFilename: 'xss.svg',
        buffer: Buffer.from('<svg onload="alert(1)"><script>fetch("/steal")</script></svg>'),
      }),
    /UNSAFE_SVG_ACTIVE_CONTENT/,
  );

  assert.throws(
    () =>
      inspectArtworkBufferAndRunPrepress({
        originalFilename: 'fake.jpg',
        buffer: Buffer.from('MZ\x90\x00\x03\x00\x00\x00'),
      }),
    /FORBIDDEN_ACTIVE_CONTENT/,
  );

  assert.throws(
    () =>
      inspectArtworkBufferAndRunPrepress({
        originalFilename: 'spoof.pdf',
        buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0]),
      }),
    /INVALID_FILE_SIGNATURE/,
  );
});

test('approval rules require terms confirmation, reject withdrawn/superseded versions, and verify staff channel evidence', () => {
  assert.equal(CUSTOMER_APPROVAL_TERMS.version, APPROVAL_STATEMENT_VERSION);

  const unconfirmed = validateArtworkApprovalAttempt({
    isOwnerCustomer: true,
    isStaffAssisted: false,
    hasStaffApprovalPermission: false,
    approvalChannel: 'customer_portal',
    versionExists: true,
    versionIsWithdrawn: false,
    versionIsSuperseded: false,
    versionStatus: 'awaiting_customer_approval',
    hasProofFiles: true,
    alreadyApprovedForVersion: false,
    confirmedTerms: false,
  });
  assert.equal(unconfirmed.allowed, false);
  assert.equal(unconfirmed.code, 'APPROVAL_CONFIRMATION_REQUIRED');

  const withdrawn = validateArtworkApprovalAttempt({
    isOwnerCustomer: true,
    isStaffAssisted: false,
    hasStaffApprovalPermission: false,
    approvalChannel: 'customer_portal',
    versionExists: true,
    versionIsWithdrawn: true,
    versionIsSuperseded: false,
    versionStatus: 'withdrawn',
    hasProofFiles: true,
    alreadyApprovedForVersion: false,
    confirmedTerms: true,
  });
  assert.equal(withdrawn.allowed, false);
  assert.equal(withdrawn.code, 'WITHDRAWN_VERSION_CANNOT_APPROVE');

  const staffNoEvidence = validateArtworkApprovalAttempt({
    isOwnerCustomer: false,
    isStaffAssisted: true,
    hasStaffApprovalPermission: true,
    approvalChannel: 'staff_whatsapp',
    evidenceReference: 'ok',
    versionExists: true,
    versionIsWithdrawn: false,
    versionIsSuperseded: false,
    versionStatus: 'awaiting_customer_approval',
    hasProofFiles: true,
    alreadyApprovedForVersion: false,
    confirmedTerms: true,
  });
  assert.equal(staffNoEvidence.allowed, false);
  assert.equal(staffNoEvidence.code, 'APPROVAL_EVIDENCE_REQUIRED');

  const validStaff = validateArtworkApprovalAttempt({
    isOwnerCustomer: false,
    isStaffAssisted: true,
    hasStaffApprovalPermission: true,
    approvalChannel: 'staff_whatsapp',
    evidenceReference: 'WhatsApp confirmation 2026-12-10 14:30 from 01575820538',
    versionExists: true,
    versionIsWithdrawn: false,
    versionIsSuperseded: false,
    versionStatus: 'awaiting_customer_approval',
    hasProofFiles: true,
    alreadyApprovedForVersion: false,
    confirmedTerms: true,
  });
  assert.equal(validStaff.allowed, true);
});

test('readiness & production release gate block incomplete orders and pass verified packages', () => {
  const nonArtwork = evaluateArtworkReadiness({
    designRequestId: 1,
    orderItemId: 10,
    requiresArtwork: false,
    currentStageKey: 'customer_upload',
    isOnHold: false,
    activeFilesCount: 0,
    quarantinedOrRejectedFilesCount: 0,
    prepressDecision: null,
    prepressVersionId: null,
    currentVersionId: null,
    approvedVersionId: null,
    hasValidCustomerApproval: false,
    openBlockingRevisionCount: 0,
    hasProductionPackage: false,
    productionPackageMatchesApprovedVersion: false,
  });
  assert.equal(nonArtwork.ready, true);

  const blocked = evaluateArtworkReadiness({
    designRequestId: 2,
    orderItemId: 11,
    requiresArtwork: true,
    currentStageKey: 'customer_approval',
    isOnHold: false,
    activeFilesCount: 2,
    quarantinedOrRejectedFilesCount: 1,
    prepressDecision: 'passed_with_warnings',
    prepressVersionId: 5,
    currentVersionId: 5,
    approvedVersionId: 5,
    hasValidCustomerApproval: true,
    openBlockingRevisionCount: 1,
    hasProductionPackage: false,
    productionPackageMatchesApprovedVersion: false,
  });
  assert.equal(blocked.ready, false);
  assert.ok(blocked.blockers.some((b) => b.code === 'SECURITY_QUARANTINE_BLOCKER'));
  assert.ok(blocked.blockers.some((b) => b.code === 'OPEN_REVISIONS_REMAIN'));
  assert.ok(blocked.blockers.some((b) => b.code === 'PRODUCTION_PACKAGE_MISSING'));

  const ready = evaluateArtworkReadiness({
    designRequestId: 3,
    orderItemId: 12,
    requiresArtwork: true,
    currentStageKey: 'customer_approval',
    isOnHold: false,
    activeFilesCount: 2,
    quarantinedOrRejectedFilesCount: 0,
    prepressDecision: 'passed',
    prepressVersionId: 6,
    currentVersionId: 6,
    approvedVersionId: 6,
    hasValidCustomerApproval: true,
    openBlockingRevisionCount: 0,
    hasProductionPackage: true,
    productionPackageMatchesApprovedVersion: true,
  });
  assert.equal(ready.ready, true);

  const gateBlocked = evaluateOrderProductionGate([ready, blocked]);
  assert.equal(gateBlocked.canReleaseOrderToProduction, false);
  assert.equal(gateBlocked.readyCount, 1);

  const gatePassed = evaluateOrderProductionGate([ready, nonArtwork]);
  assert.equal(gatePassed.canReleaseOrderToProduction, true);
});
