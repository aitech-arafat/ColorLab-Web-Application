import { Router } from 'express';
import {
  authenticateOptional,
  requireActiveAccount,
  requireAnyPermission,
  requireAuth,
  requirePermission,
} from '../../middleware/auth.js';
import { csrfProtection } from '../../middleware/csrf.js';
import { createRateLimiter } from '../../middleware/security.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import { productionController } from './production.controller.js';
import { qcEvidenceStreamUpload } from './production.storage.js';

const qcUploadRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 40,
  keyPrefix: 'qc-evidence-upload',
  keyGenerator: (req) => (req.auth ? `u:${req.auth.user.id}` : req.ip || 'anon'),
});

const VIEW_PRODUCTION_WORKSPACE_PERMS = [
  'production.view',
  'production.view_all',
  'production.execute_tasks',
  'production.manage_job_cards',
  'production.manage_schedules',
  'production.inspect_qc',
  'production.complete',
] as const;

// Customer production tracking router (authenticated customer order owner or staff)
export const customerProductionRouter = Router();
customerProductionRouter.use(authenticateOptional, requireAuth, requireActiveAccount);
customerProductionRouter.get(
  '/orders/:orderIdOrNumber',
  asyncHandler(productionController.getCustomerOrderTracking),
);

// Private QC inspection evidence access router
export const privateQcEvidenceRouter = Router();
privateQcEvidenceRouter.use(authenticateOptional, requireAuth, requireActiveAccount);
privateQcEvidenceRouter.get(
  '/:evidenceUuid',
  requireAnyPermission(...VIEW_PRODUCTION_WORKSPACE_PERMS),
  asyncHandler(productionController.downloadQcEvidence),
);

// Admin & Staff Production ERP router
export const adminProductionRouter = Router();
adminProductionRouter.use(authenticateOptional, requireAuth, requireActiveAccount);

adminProductionRouter.get(
  '/dashboard',
  requireAnyPermission(...VIEW_PRODUCTION_WORKSPACE_PERMS),
  asyncHandler(productionController.getDashboard),
);

adminProductionRouter.get(
  '/reports',
  requireAnyPermission('production.view_reports', 'production.view_all'),
  asyncHandler(productionController.getOperationalReports),
);

adminProductionRouter.get(
  '/orders/:orderId/eligibility',
  requireAnyPermission('production.release', 'production.create', 'production.view_all'),
  asyncHandler(productionController.checkOrderEligibility),
);

adminProductionRouter.get(
  '/calendar',
  requireAnyPermission('production.manage_schedules', 'production.view_all', 'production.execute_tasks'),
  asyncHandler(productionController.listCalendarSchedules),
);

adminProductionRouter.post(
  '/schedules',
  csrfProtection,
  requirePermission('production.manage_schedules'),
  asyncHandler(productionController.createSchedule),
);

adminProductionRouter.patch(
  '/schedules/:scheduleId',
  csrfProtection,
  requirePermission('production.manage_schedules'),
  asyncHandler(productionController.updateSchedule),
);

adminProductionRouter.get(
  '/machines',
  requireAnyPermission(...VIEW_PRODUCTION_WORKSPACE_PERMS),
  asyncHandler(productionController.listMachinesAndWindows),
);

adminProductionRouter.patch(
  '/machines/:machineId',
  csrfProtection,
  requirePermission('production.manage_machines'),
  asyncHandler(productionController.updateMachineConfig),
);

adminProductionRouter.post(
  '/machines/:machineId/windows',
  csrfProtection,
  requirePermission('production.manage_machines'),
  asyncHandler(productionController.createMachineWindow),
);

adminProductionRouter.patch(
  '/machine-windows/:windowId',
  csrfProtection,
  requirePermission('production.manage_machines'),
  asyncHandler(productionController.resolveMachineWindow),
);

adminProductionRouter.get(
  '/jobs',
  requireAnyPermission(...VIEW_PRODUCTION_WORKSPACE_PERMS),
  asyncHandler(productionController.listJobs),
);

adminProductionRouter.post(
  '/jobs',
  csrfProtection,
  requireAnyPermission('production.release', 'production.create', 'production.manage'),
  asyncHandler(productionController.createJob),
);

adminProductionRouter.get(
  '/jobs/:id',
  requireAnyPermission(...VIEW_PRODUCTION_WORKSPACE_PERMS),
  asyncHandler(productionController.getJobDetail),
);

adminProductionRouter.get(
  '/jobs/:id/print-card',
  requireAnyPermission(...VIEW_PRODUCTION_WORKSPACE_PERMS),
  asyncHandler(productionController.getPrintableJobCard),
);

adminProductionRouter.patch(
  '/job-cards/:jobCardId',
  csrfProtection,
  requireAnyPermission('production.manage_job_cards', 'production.assign'),
  asyncHandler(productionController.updateJobCard),
);

adminProductionRouter.post(
  '/job-cards/:jobCardId/stage',
  csrfProtection,
  requireAnyPermission('production.manage_job_cards', 'production.update_task', 'production.complete'),
  asyncHandler(productionController.transitionStage),
);

adminProductionRouter.post(
  '/job-cards/:jobCardId/hold',
  csrfProtection,
  requirePermission('production.manage_holds'),
  asyncHandler(productionController.holdJob),
);

adminProductionRouter.post(
  '/job-cards/:jobCardId/resume',
  csrfProtection,
  requirePermission('production.manage_holds'),
  asyncHandler(productionController.resumeJob),
);

adminProductionRouter.post(
  '/job-cards/:jobCardId/tasks',
  csrfProtection,
  requireAnyPermission('production.manage_job_cards', 'production.assign'),
  asyncHandler(productionController.addTask),
);

adminProductionRouter.post(
  '/tasks/:taskId/action',
  csrfProtection,
  requireAnyPermission('production.execute_tasks', 'production.update_task', 'production.manage_job_cards'),
  asyncHandler(productionController.performTaskAction),
);

adminProductionRouter.patch(
  '/materials/:materialReqId',
  csrfProtection,
  requireAnyPermission('production.manage_materials', 'production.approve_corrections'),
  asyncHandler(productionController.updateMaterialRequirement),
);

adminProductionRouter.post(
  '/materials/:materialReqId/requests',
  csrfProtection,
  requirePermission('production.manage_materials'),
  asyncHandler(productionController.createMaterialRequest),
);

adminProductionRouter.post(
  '/job-cards/:jobCardId/qc',
  csrfProtection,
  requireAnyPermission('production.inspect_qc', 'production.approve_qc'),
  asyncHandler(productionController.createQcInspection),
);

adminProductionRouter.post(
  '/qc/:qcRecordId/evidence',
  qcUploadRateLimiter,
  csrfProtection,
  requireAnyPermission('production.inspect_qc', 'production.approve_qc'),
  qcEvidenceStreamUpload.array('files', 5),
  asyncHandler(productionController.uploadQcEvidence),
);

adminProductionRouter.post(
  '/job-cards/:jobCardId/rework',
  csrfProtection,
  requirePermission('production.manage_rework'),
  asyncHandler(productionController.createRework),
);

adminProductionRouter.patch(
  '/rework/:reworkId',
  csrfProtection,
  requireAnyPermission('production.manage_rework', 'production.execute_tasks'),
  asyncHandler(productionController.resolveRework),
);

adminProductionRouter.post(
  '/job-cards/:jobCardId/reprint',
  csrfProtection,
  requirePermission('production.manage_rework'),
  asyncHandler(productionController.createReprint),
);

adminProductionRouter.post(
  '/job-cards/:jobCardId/wastage',
  csrfProtection,
  requireAnyPermission('production.record_wastage', 'production.execute_tasks'),
  asyncHandler(productionController.recordWastage),
);

adminProductionRouter.post(
  '/job-cards/:jobCardId/costs',
  csrfProtection,
  requirePermission('production.view_costs'),
  asyncHandler(productionController.recordCost),
);

adminProductionRouter.post(
  '/job-cards/:jobCardId/change-requests',
  csrfProtection,
  requirePermission('production.approve_corrections'),
  asyncHandler(productionController.createChangeRequest),
);

adminProductionRouter.post(
  '/job-cards/:jobCardId/packages',
  csrfProtection,
  requireAnyPermission('production.complete', 'production.execute_tasks'),
  asyncHandler(productionController.createPackage),
);

adminProductionRouter.post(
  '/job-cards/:jobCardId/complete',
  csrfProtection,
  requirePermission('production.complete'),
  asyncHandler(productionController.completeProduction),
);
