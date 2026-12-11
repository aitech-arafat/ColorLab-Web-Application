import fs from 'node:fs';
import type { Request, Response } from 'express';
import { getRequestMeta } from '../../middleware/security.js';
import { productionRepository } from './production.repository.js';
import { productionService, type StagedEvidenceFile } from './production.service.js';
import {
  changeRequestSchema,
  completeProductionSchema,
  createPackageSchema,
  createProductionJobSchema,
  createQcInspectionSchema,
  createReprintSchema,
  createReworkSchema,
  createScheduleSchema,
  createTaskSchema,
  holdJobSchema,
  materialRequestSchema,
  recordCostSchema,
  recordWastageSchema,
  resolveMachineWindowSchema,
  resolveReworkSchema,
  resumeJobSchema,
  stageTransitionSchema,
  taskActionSchema,
  updateJobCardSchema,
  updateMachineConfigSchema,
  updateMaterialRequirementSchema,
  updateScheduleSchema,
  machineWindowSchema,
} from './production.validator.js';

function streamQcEvidence(
  res: Response,
  info: { absPath: string; originalFilename: string; mimeType: string; fileSizeBytes: number },
  inline: boolean,
) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  res.setHeader('Content-Type', info.mimeType || 'application/octet-stream');
  res.setHeader('Content-Length', String(info.fileSizeBytes));
  res.setHeader(
    'Content-Disposition',
    `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(info.originalFilename)}`,
  );
  const stream = fs.createReadStream(info.absPath);
  stream.on('error', () => {
    if (!res.headersSent) {
      res.status(500).json({
        success: false,
        error: { code: 'FILE_STREAM_ERROR', message: 'Failed to stream QC evidence file.' },
      });
    } else {
      res.destroy();
    }
  });
  stream.pipe(res);
}

export const productionController = {
  async getDashboard(req: Request, res: Response) {
    const hasViewAll = productionService.hasViewAllAccess(req.auth!);
    const [summary, stages, templates, eligibleOrders] = await Promise.all([
      productionRepository.getDashboardSummary(req.auth!, hasViewAll),
      productionRepository.listStages(),
      productionRepository.listRoutingTemplates(),
      hasViewAll ? productionService.listOrdersAwaitingProduction() : Promise.resolve([]),
    ]);
    res.json({
      success: true,
      data: { summary, stages, templates, eligibleOrders },
    });
  },

  async listJobs(req: Request, res: Response) {
    const hasViewAll = productionService.hasViewAllAccess(req.auth!);
    const data = await productionRepository.listJobs({
      actor: req.auth!,
      hasViewAll,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      stageKey: typeof req.query.stageKey === 'string' ? req.query.stageKey : undefined,
      priority: typeof req.query.priority === 'string' ? req.query.priority : undefined,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      assignedOnly: req.query.assignedOnly === 'true',
      limit: req.query.limit ? Number(req.query.limit) : 30,
      offset: req.query.offset ? Number(req.query.offset) : 0,
    });
    res.json({ success: true, data });
  },

  async checkOrderEligibility(req: Request, res: Response) {
    const orderId = Number(req.params.orderId);
    const data = await productionService.evaluateOrderEligibility(orderId);
    res.json({ success: true, data });
  },

  async createJob(req: Request, res: Response) {
    const input = createProductionJobSchema.parse(req.body);
    const data = await productionService.createProductionJob({
      auth: req.auth!,
      input,
      meta: getRequestMeta(req),
    });
    res.status(201).json({ success: true, data });
  },

  async getJobDetail(req: Request, res: Response) {
    const data = await productionService.getJobDetail(req.auth!, String(req.params.id));
    res.json({ success: true, data });
  },

  async getPrintableJobCard(req: Request, res: Response) {
    const html = await productionService.getPrintableJobCardHtml(req.auth!, String(req.params.id));
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(html);
  },

  async updateJobCard(req: Request, res: Response) {
    const input = updateJobCardSchema.parse(req.body);
    const data = await productionService.updateJobCard({
      auth: req.auth!,
      jobCardId: Number(req.params.jobCardId),
      input,
      meta: getRequestMeta(req),
    });
    res.json({ success: true, data });
  },

  async transitionStage(req: Request, res: Response) {
    const input = stageTransitionSchema.parse(req.body);
    const data = await productionService.transitionJobStage({
      auth: req.auth!,
      jobCardId: Number(req.params.jobCardId),
      input,
      meta: getRequestMeta(req),
    });
    res.json({ success: true, data });
  },

  async holdJob(req: Request, res: Response) {
    const input = holdJobSchema.parse(req.body);
    const data = await productionService.holdJob({
      auth: req.auth!,
      jobCardId: Number(req.params.jobCardId),
      input,
      meta: getRequestMeta(req),
    });
    res.json({ success: true, data });
  },

  async resumeJob(req: Request, res: Response) {
    const input = resumeJobSchema.parse(req.body);
    const data = await productionService.resumeJob({
      auth: req.auth!,
      jobCardId: Number(req.params.jobCardId),
      input,
      meta: getRequestMeta(req),
    });
    res.json({ success: true, data });
  },

  async addTask(req: Request, res: Response) {
    const input = createTaskSchema.parse(req.body);
    const data = await productionService.addTask({
      auth: req.auth!,
      jobCardId: Number(req.params.jobCardId),
      input,
      meta: getRequestMeta(req),
    });
    res.status(201).json({ success: true, data });
  },

  async performTaskAction(req: Request, res: Response) {
    const input = taskActionSchema.parse(req.body);
    const data = await productionService.performTaskAction({
      auth: req.auth!,
      taskId: Number(req.params.taskId),
      input,
      meta: getRequestMeta(req),
    });
    res.json({ success: true, data });
  },

  async listCalendarSchedules(req: Request, res: Response) {
    const data = await productionRepository.listCalendarSchedules({
      startDate: typeof req.query.startDate === 'string' ? req.query.startDate : undefined,
      endDate: typeof req.query.endDate === 'string' ? req.query.endDate : undefined,
      machineId: req.query.machineId ? Number(req.query.machineId) : undefined,
      staffId: req.query.staffId ? Number(req.query.staffId) : undefined,
    });
    res.json({ success: true, data });
  },

  async createSchedule(req: Request, res: Response) {
    const input = createScheduleSchema.parse(req.body);
    const data = await productionService.createSchedule({
      auth: req.auth!,
      input,
      meta: getRequestMeta(req),
    });
    res.status(201).json({ success: true, data });
  },

  async updateSchedule(req: Request, res: Response) {
    const input = updateScheduleSchema.parse(req.body);
    const data = await productionService.updateSchedule({
      auth: req.auth!,
      scheduleId: Number(req.params.scheduleId),
      input,
      meta: getRequestMeta(req),
    });
    res.json({ success: true, data });
  },

  async listMachinesAndWindows(_req: Request, res: Response) {
    const data = await productionRepository.listMachinesAndWindows();
    res.json({ success: true, data });
  },

  async updateMachineConfig(req: Request, res: Response) {
    const input = updateMachineConfigSchema.parse(req.body);
    const data = await productionService.updateMachineConfig({
      auth: req.auth!,
      machineId: Number(req.params.machineId),
      input,
      meta: getRequestMeta(req),
    });
    res.json({ success: true, data });
  },

  async createMachineWindow(req: Request, res: Response) {
    const input = machineWindowSchema.parse(req.body);
    const data = await productionService.createMachineWindow({
      auth: req.auth!,
      machineId: Number(req.params.machineId),
      input,
      meta: getRequestMeta(req),
    });
    res.status(201).json({ success: true, data });
  },

  async resolveMachineWindow(req: Request, res: Response) {
    const input = resolveMachineWindowSchema.parse(req.body);
    const data = await productionService.resolveMachineWindow({
      auth: req.auth!,
      windowId: Number(req.params.windowId),
      input,
      meta: getRequestMeta(req),
    });
    res.json({ success: true, data });
  },

  async updateMaterialRequirement(req: Request, res: Response) {
    const input = updateMaterialRequirementSchema.parse(req.body);
    const data = await productionService.updateMaterialRequirement({
      auth: req.auth!,
      materialRequirementId: Number(req.params.materialReqId),
      input,
      meta: getRequestMeta(req),
    });
    res.json({ success: true, data });
  },

  async createMaterialRequest(req: Request, res: Response) {
    const input = materialRequestSchema.parse(req.body);
    const data = await productionService.createMaterialRequest({
      auth: req.auth!,
      materialRequirementId: Number(req.params.materialReqId),
      input,
      meta: getRequestMeta(req),
    });
    res.status(201).json({ success: true, data });
  },

  async createQcInspection(req: Request, res: Response) {
    const input = createQcInspectionSchema.parse(req.body);
    const data = await productionService.createQcInspection({
      auth: req.auth!,
      jobCardId: Number(req.params.jobCardId),
      input,
      meta: getRequestMeta(req),
    });
    res.status(201).json({ success: true, data });
  },

  async uploadQcEvidence(req: Request, res: Response) {
    const files = (req.files as StagedEvidenceFile[] | undefined) ?? [];
    const evidenceTypeRaw = String(req.body?.evidenceType || 'inspection_photo');
    const evidenceType = (
      ['inspection_photo', 'defect_photo', 'measurement_record', 'sample_ref', 'supporting_doc'].includes(
        evidenceTypeRaw,
      )
        ? evidenceTypeRaw
        : 'inspection_photo'
    ) as 'inspection_photo' | 'defect_photo' | 'measurement_record' | 'sample_ref' | 'supporting_doc';

    const data = await productionService.uploadQcEvidence({
      auth: req.auth!,
      qcRecordId: Number(req.params.qcRecordId),
      files,
      evidenceType,
      defectId: req.body?.defectId ? Number(req.body.defectId) : null,
      notes: typeof req.body?.notes === 'string' ? req.body.notes : null,
      meta: getRequestMeta(req),
    });
    res.status(201).json({ success: true, data });
  },

  async downloadQcEvidence(req: Request, res: Response) {
    const info = await productionService.authorizeAndLocateQcEvidence({
      auth: req.auth!,
      evidenceUuid: String(req.params.evidenceUuid),
    });
    const inline = req.query.mode === 'preview' && info.mimeType !== 'application/pdf';
    streamQcEvidence(res, info, inline);
  },

  async createRework(req: Request, res: Response) {
    const input = createReworkSchema.parse(req.body);
    const data = await productionService.createRework({
      auth: req.auth!,
      jobCardId: Number(req.params.jobCardId),
      input,
      meta: getRequestMeta(req),
    });
    res.status(201).json({ success: true, data });
  },

  async resolveRework(req: Request, res: Response) {
    const input = resolveReworkSchema.parse(req.body);
    const data = await productionService.resolveRework({
      auth: req.auth!,
      reworkId: Number(req.params.reworkId),
      input,
      meta: getRequestMeta(req),
    });
    res.json({ success: true, data });
  },

  async createReprint(req: Request, res: Response) {
    const input = createReprintSchema.parse(req.body);
    const data = await productionService.createReprintRequest({
      auth: req.auth!,
      jobCardId: Number(req.params.jobCardId),
      input,
      meta: getRequestMeta(req),
    });
    res.status(201).json({ success: true, data });
  },

  async recordWastage(req: Request, res: Response) {
    const input = recordWastageSchema.parse(req.body);
    const data = await productionService.recordWastage({
      auth: req.auth!,
      jobCardId: Number(req.params.jobCardId),
      input,
      meta: getRequestMeta(req),
    });
    res.status(201).json({ success: true, data });
  },

  async recordCost(req: Request, res: Response) {
    const input = recordCostSchema.parse(req.body);
    const data = await productionService.recordCost({
      auth: req.auth!,
      jobCardId: Number(req.params.jobCardId),
      input,
      meta: getRequestMeta(req),
    });
    res.status(201).json({ success: true, data });
  },

  async createChangeRequest(req: Request, res: Response) {
    const input = changeRequestSchema.parse(req.body);
    const data = await productionService.createChangeRequest({
      auth: req.auth!,
      jobCardId: Number(req.params.jobCardId),
      input,
      meta: getRequestMeta(req),
    });
    res.status(201).json({ success: true, data });
  },

  async createPackage(req: Request, res: Response) {
    const input = createPackageSchema.parse(req.body);
    const data = await productionService.createPackage({
      auth: req.auth!,
      jobCardId: Number(req.params.jobCardId),
      input,
      meta: getRequestMeta(req),
    });
    res.status(201).json({ success: true, data });
  },

  async completeProduction(req: Request, res: Response) {
    const input = completeProductionSchema.parse(req.body);
    const data = await productionService.completeProduction({
      auth: req.auth!,
      jobCardId: Number(req.params.jobCardId),
      input,
      meta: getRequestMeta(req),
    });
    res.json({ success: true, data });
  },

  async getOperationalReports(_req: Request, res: Response) {
    const data = await productionRepository.getOperationalReports();
    res.json({ success: true, data });
  },

  async getCustomerOrderTracking(req: Request, res: Response) {
    const data = await productionService.getCustomerOrderProductionTracking({
      auth: req.auth!,
      orderIdOrNumber: String(req.params.orderIdOrNumber),
    });
    res.json({ success: true, data });
  },
};
