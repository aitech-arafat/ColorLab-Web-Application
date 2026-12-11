import fs from 'node:fs/promises';
import { AppError } from '../../errors/AppError.js';
import { isValidBangladeshPhone, normalizeBangladeshPhone, sanitizePlainText } from '../../utils/sanitizeText.js';
import type { AuthContextData } from '../auth/auth.types.js';
import { canActorAccessCustomerRecord, canActorViewAllCustomers } from '../customers/customers.pure.js';
import { customersRepository } from '../customers/customers.repository.js';
import { ordersRepository } from '../orders/orders.repository.js';
import { quotationsService } from '../quotations/quotations.service.js';
import { crmRepository } from './crm.repository.js';
import { resolveSafeCustomerDocumentPath, savePrivateCustomerDocument } from './crm.storage.js';
import type {
  CommunicationChannel,
  CommunicationDirection,
  CustomerDocumentCategory,
  FollowUpPriority,
  InquirySource,
  InquiryStatus,
  ServiceIssueCategory,
  ServiceIssueStatus,
} from './crm.types.js';

function dhakaDateTimeToUtcSql(dateStr: string, timeStr?: string | null): string {
  const cleanTime = timeStr ? (timeStr.length === 5 ? `${timeStr}:00` : timeStr) : '18:00:00';
  const parsed = new Date(`${dateStr}T${cleanTime}+06:00`);
  if (Number.isNaN(parsed.getTime())) {
    throw new AppError('Invalid Dhaka follow-up date/time.', 422, 'INVALID_DATE');
  }
  return parsed.toISOString().slice(0, 19).replace('T', ' ');
}

function isoToMysqlUtc(isoStr: string): string {
  const parsed = new Date(isoStr);
  if (Number.isNaN(parsed.getTime())) {
    throw new AppError('Invalid timestamp provided.', 422, 'INVALID_DATE');
  }
  return parsed.toISOString().slice(0, 19).replace('T', ' ');
}

export class CrmService {
  private async assertCustomerAccess(actor: AuthContextData, customerId: number) {
    const row = await customersRepository.getCustomerCoreRow(customerId);
    if (!row) {
      throw new AppError('Customer profile not found.', 404, 'CUSTOMER_NOT_FOUND');
    }
    const allowed = canActorAccessCustomerRecord(actor, {
      assignedSalesExecutiveId: row.assigned_sales_executive_id
        ? Number(row.assigned_sales_executive_id)
        : null,
      createdBy: row.created_by ? Number(row.created_by) : null,
    });
    if (!allowed) {
      throw new AppError(
        'You do not have permission to access this customer CRM record.',
        403,
        'FORBIDDEN_CUSTOMER_SCOPE',
      );
    }
    return row;
  }

  async getSalesWorkspaceSummary(actor: AuthContextData) {
    return crmRepository.getSalesWorkspaceSummary(actor);
  }

  async listInquiries(
    actor: AuthContextData,
    query: Parameters<typeof crmRepository.listInquiries>[1],
  ) {
    const data = await crmRepository.listInquiries(actor, query);
    return { ...data, page: query.page, limit: query.limit };
  }

  async createInquiry(
    actor: AuthContextData,
    input: {
      customerId?: number | null;
      prospectName: string;
      prospectPhone: string;
      prospectEmail?: string | null;
      companyName?: string | null;
      inquirySource: InquirySource;
      subject: string;
      printingRequirements: string;
      categoryId?: number | null;
      estimatedQuantity?: number | null;
      expectedCompletionDate?: string | null;
      assignedSalesExecutiveId?: number | null;
      followUpDate?: string | null;
    },
    meta: { ipAddress: string; userAgent: string },
  ) {
    const phone = normalizeBangladeshPhone(input.prospectPhone);
    if (!isValidBangladeshPhone(phone)) {
      throw new AppError('Please provide a valid Bangladesh mobile phone number.', 422, 'INVALID_PHONE_FORMAT');
    }
    if (input.customerId) {
      await this.assertCustomerAccess(actor, input.customerId);
    }

    const canAssign =
      canActorViewAllCustomers(actor) || actor.permissions.includes('customers.assign');
    const assignedExecId =
      input.assignedSalesExecutiveId !== undefined
        ? canAssign
          ? input.assignedSalesExecutiveId
          : actor.user.id
        : actor.user.id;

    const id = await crmRepository.createInquiry(actor.user.id, {
      ...input,
      prospectName: sanitizePlainText(input.prospectName, 160) || input.prospectName,
      prospectPhone: phone,
      prospectEmail: input.prospectEmail ? input.prospectEmail.trim().toLowerCase() : null,
      companyName: sanitizePlainText(input.companyName, 191),
      subject: sanitizePlainText(input.subject, 200) || input.subject,
      printingRequirements:
        sanitizePlainText(input.printingRequirements, 5000) || input.printingRequirements,
      assignedSalesExecutiveId: assignedExecId,
    });

    const inquiry = await crmRepository.getInquiryById(id);
    await customersRepository.writeAuditLog(null, {
      actorUserId: actor.user.id,
      actionType: 'CRM_INQUIRY_CREATED',
      entityType: 'customer_inquiries',
      entityId: id,
      summary: `Created CRM inquiry ${inquiry?.inquiryNumber ?? id} (${input.subject})`,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return { inquiry };
  }

  async updateInquiry(
    actor: AuthContextData,
    id: number,
    input: {
      customerId?: number | null;
      status?: InquiryStatus;
      assignedSalesExecutiveId?: number | null;
      followUpDate?: string | null;
      subject?: string;
      printingRequirements?: string;
    },
    meta: { ipAddress: string; userAgent: string },
  ) {
    const existing = await crmRepository.getInquiryById(id);
    if (!existing) {
      throw new AppError('Customer inquiry not found.', 404, 'INQUIRY_NOT_FOUND');
    }
    if (
      !canActorViewAllCustomers(actor) &&
      existing.assignedSalesExecutiveId !== actor.user.id
    ) {
      throw new AppError('You do not have access to this inquiry.', 403, 'FORBIDDEN');
    }

    await crmRepository.updateInquiry(id, {
      customerId: input.customerId,
      status: input.status,
      assignedSalesExecutiveId: input.assignedSalesExecutiveId,
      followUpDate: input.followUpDate,
      subject: input.subject ? sanitizePlainText(input.subject, 200) ?? undefined : undefined,
      printingRequirements: input.printingRequirements
        ? sanitizePlainText(input.printingRequirements, 5000) ?? undefined
        : undefined,
    });

    await customersRepository.writeAuditLog(null, {
      actorUserId: actor.user.id,
      actionType: 'CRM_INQUIRY_UPDATED',
      entityType: 'customer_inquiries',
      entityId: id,
      summary: `Updated CRM inquiry ${existing.inquiryNumber}`,
      newValues: input,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return { inquiry: await crmRepository.getInquiryById(id) };
  }

  async convertInquiryToQuotation(
    actor: AuthContextData,
    id: number,
    meta: { ipAddress: string; userAgent: string },
  ) {
    const inquiry = await crmRepository.getInquiryById(id);
    if (!inquiry) {
      throw new AppError('Customer inquiry not found.', 404, 'INQUIRY_NOT_FOUND');
    }
    if (inquiry.convertedQuoteId) {
      throw new AppError(
        `This inquiry has already been converted to quotation ${inquiry.convertedQuoteNumber}.`,
        409,
        'INQUIRY_ALREADY_CONVERTED',
      );
    }

    const canCreateQuote =
      actor.roles.includes('super_admin') || actor.permissions.includes('quotations.create');
    if (!canCreateQuote) {
      throw new AppError(
        'Permission quotations.create is required to convert an inquiry into a quotation.',
        403,
        'FORBIDDEN',
      );
    }

    const quote = await quotationsService.createAdminQuotation(actor, {
      customerId: inquiry.customerId,
      contactName: inquiry.prospectName,
      contactPhone: inquiry.prospectPhone,
      contactEmail: inquiry.prospectEmail,
      companyName: inquiry.companyName,
      categoryId: inquiry.categoryId,
      notes: `Converted from Inquiry ${inquiry.inquiryNumber}\n\n${inquiry.printingRequirements}`,
      items: [
        {
          itemTitle: inquiry.subject,
          quantity: inquiry.estimatedQuantity ?? 500,
          notes: inquiry.printingRequirements.slice(0, 450),
          useDynamicPricing: false,
          unitPrice: 0,
        },
      ],
    });

    await crmRepository.updateInquiry(id, {
      status: 'quoted',
      convertedQuoteId: quote.id,
    });

    await customersRepository.writeAuditLog(null, {
      actorUserId: actor.user.id,
      actionType: 'CRM_INQUIRY_CONVERTED_TO_QUOTE',
      entityType: 'customer_inquiries',
      entityId: id,
      summary: `Converted inquiry ${inquiry.inquiryNumber} -> quotation ${quote.quoteNumber}`,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return {
      inquiry: await crmRepository.getInquiryById(id),
      quotation: quote,
    };
  }

  async listCustomerCommunications(actor: AuthContextData, customerId: number) {
    await this.assertCustomerAccess(actor, customerId);
    return crmRepository.listCustomerCommunications(customerId);
  }

  async createCustomerCommunication(
    actor: AuthContextData,
    customerId: number,
    input: {
      inquiryId?: number | null;
      quoteId?: number | null;
      orderId?: number | null;
      channel: CommunicationChannel;
      direction: CommunicationDirection;
      subject: string;
      summary: string;
      communicationAt?: string;
      followUpRequired: boolean;
      nextFollowUpAt?: string | null;
    },
    meta: { ipAddress: string; userAgent: string },
  ) {
    await this.assertCustomerAccess(actor, customerId);
    const commId = await crmRepository.createCommunication(actor.user.id, customerId, {
      inquiryId: input.inquiryId,
      quoteId: input.quoteId,
      orderId: input.orderId,
      channel: input.channel,
      direction: input.direction,
      subject: sanitizePlainText(input.subject, 200) || input.subject,
      summary: sanitizePlainText(input.summary, 4000) || input.summary,
      communicationAtSql: input.communicationAt ? isoToMysqlUtc(input.communicationAt) : null,
      followUpRequired: input.followUpRequired,
      nextFollowUpAtSql: input.nextFollowUpAt ? isoToMysqlUtc(input.nextFollowUpAt) : null,
    });

    // If follow-up is requested with a timestamp, also schedule an actionable CRM follow-up task
    if (input.followUpRequired && input.nextFollowUpAt) {
      const nextDate = new Date(input.nextFollowUpAt);
      if (!Number.isNaN(nextDate.getTime())) {
        const dhakaLocal = new Date(nextDate.getTime() + 6 * 60 * 60 * 1000);
        const datePart = dhakaLocal.toISOString().slice(0, 10);
        const timePart = dhakaLocal.toISOString().slice(11, 19);
        await crmRepository.createFollowUp(actor.user.id, {
          customerId,
          inquiryId: input.inquiryId,
          quoteId: input.quoteId,
          orderId: input.orderId,
          assignedStaffId: actor.user.id,
          title: `Follow-up: ${sanitizePlainText(input.subject, 160) || input.subject}`,
          followUpDate: datePart,
          followUpTime: timePart,
          dueAtUtcSql: nextDate.toISOString().slice(0, 19).replace('T', ' '),
          priority: 'normal',
          instructions: sanitizePlainText(input.summary, 500),
        });
      }
    }

    await customersRepository.writeAuditLog(null, {
      actorUserId: actor.user.id,
      actionType: 'CRM_COMMUNICATION_LOGGED',
      entityType: 'customer_communications',
      entityId: commId,
      summary: `Logged ${input.channel} (${input.direction}) for customer #${customerId}`,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return {
      id: commId,
      communications: await crmRepository.listCustomerCommunications(customerId),
    };
  }

  async listFollowUps(
    actor: AuthContextData,
    query: Parameters<typeof crmRepository.listFollowUps>[1],
  ) {
    const data = await crmRepository.listFollowUps(actor, query);
    return { ...data, page: query.page, limit: query.limit };
  }

  async createFollowUp(
    actor: AuthContextData,
    input: {
      customerId: number;
      inquiryId?: number | null;
      quoteId?: number | null;
      orderId?: number | null;
      assignedStaffId?: number;
      title: string;
      followUpDate: string;
      followUpTime?: string | null;
      priority: FollowUpPriority;
      instructions?: string | null;
    },
    meta: { ipAddress: string; userAgent: string },
  ) {
    await this.assertCustomerAccess(actor, input.customerId);
    const staffId =
      input.assignedStaffId && canActorViewAllCustomers(actor)
        ? input.assignedStaffId
        : actor.user.id;
    const dueAtUtcSql = dhakaDateTimeToUtcSql(input.followUpDate, input.followUpTime);

    const id = await crmRepository.createFollowUp(actor.user.id, {
      customerId: input.customerId,
      inquiryId: input.inquiryId,
      quoteId: input.quoteId,
      orderId: input.orderId,
      assignedStaffId: staffId,
      title: sanitizePlainText(input.title, 200) || input.title,
      followUpDate: input.followUpDate,
      followUpTime: input.followUpTime ?? null,
      dueAtUtcSql,
      priority: input.priority,
      instructions: sanitizePlainText(input.instructions, 2000),
    });

    await customersRepository.writeAuditLog(null, {
      actorUserId: actor.user.id,
      actionType: 'CRM_FOLLOW_UP_SCHEDULED',
      entityType: 'customer_follow_ups',
      entityId: id,
      summary: `Scheduled follow-up "${input.title}" due ${input.followUpDate}`,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return { id };
  }

  async resolveFollowUp(
    actor: AuthContextData,
    id: number,
    status: 'completed' | 'cancelled',
    notes: string | null,
    meta: { ipAddress: string; userAgent: string },
  ) {
    const row = await crmRepository.getFollowUpRow(id);
    if (!row) {
      throw new AppError('Follow-up task not found.', 404, 'FOLLOW_UP_NOT_FOUND');
    }
    if (
      !canActorViewAllCustomers(actor) &&
      Number(row.assigned_staff_id) !== actor.user.id &&
      Number(row.created_by) !== actor.user.id
    ) {
      throw new AppError('You do not have permission to update this follow-up.', 403, 'FORBIDDEN');
    }

    await crmRepository.completeOrCancelFollowUp(
      actor.user.id,
      id,
      status,
      sanitizePlainText(notes, 2000),
    );
    await customersRepository.writeAuditLog(null, {
      actorUserId: actor.user.id,
      actionType: status === 'completed' ? 'CRM_FOLLOW_UP_COMPLETED' : 'CRM_FOLLOW_UP_CANCELLED',
      entityType: 'customer_follow_ups',
      entityId: id,
      summary: `Marked follow-up #${id} as ${status}`,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
    return { updated: true, status };
  }

  async listCustomerDocuments(actor: AuthContextData, customerId: number) {
    await this.assertCustomerAccess(actor, customerId);
    return crmRepository.listCustomerDocuments(customerId);
  }

  async uploadCustomerDocument(
    actor: AuthContextData,
    customerId: number,
    file: { originalname: string; buffer: Buffer },
    metaInput: { documentCategory: CustomerDocumentCategory; title: string; notes?: string | null },
    reqMeta: { ipAddress: string; userAgent: string },
  ) {
    await this.assertCustomerAccess(actor, customerId);
    const saved = await savePrivateCustomerDocument({
      customerId,
      originalName: file.originalname,
      buffer: file.buffer,
    });

    const docId = await crmRepository.createCustomerDocument({
      documentUuid: saved.documentUuid,
      customerId,
      documentCategory: metaInput.documentCategory,
      title: sanitizePlainText(metaInput.title, 180) || metaInput.title,
      originalFilename: sanitizePlainText(file.originalname, 255) || 'document',
      storedFilename: saved.storedFilename,
      relativePath: saved.relativePath,
      mimeType: saved.mimeType,
      fileSizeBytes: saved.fileSizeBytes,
      sha256Hash: saved.sha256Hash,
      notes: sanitizePlainText(metaInput.notes, 500),
      uploadedBy: actor.user.id,
    });

    await customersRepository.writeAuditLog(null, {
      actorUserId: actor.user.id,
      actionType: 'CUSTOMER_DOCUMENT_UPLOADED',
      entityType: 'customer_documents',
      entityId: docId,
      summary: `Uploaded private document "${metaInput.title}" (${metaInput.documentCategory}) for customer #${customerId}`,
      ipAddress: reqMeta.ipAddress,
      userAgent: reqMeta.userAgent,
    });

    return {
      id: docId,
      documents: await crmRepository.listCustomerDocuments(customerId),
    };
  }

  async downloadCustomerDocument(actor: AuthContextData, customerId: number, docId: number) {
    await this.assertCustomerAccess(actor, customerId);
    const row = await crmRepository.findCustomerDocumentById(customerId, docId);
    if (!row || Boolean(row.is_archived)) {
      throw new AppError('Customer document not found.', 404, 'DOCUMENT_NOT_FOUND');
    }

    const absPath = resolveSafeCustomerDocumentPath(String(row.relative_path));
    const buffer = await fs.readFile(absPath).catch(() => null);
    if (!buffer) {
      throw new AppError('Stored customer document could not be found.', 404, 'FILE_MISSING');
    }

    return {
      buffer,
      mimeType: String(row.mime_type),
      originalFilename: String(row.original_filename),
    };
  }

  async archiveCustomerDocument(
    actor: AuthContextData,
    customerId: number,
    docId: number,
    reqMeta: { ipAddress: string; userAgent: string },
  ) {
    await this.assertCustomerAccess(actor, customerId);
    const ok = await crmRepository.archiveCustomerDocument(actor.user.id, customerId, docId);
    if (!ok) {
      throw new AppError('Customer document not found.', 404, 'DOCUMENT_NOT_FOUND');
    }
    await customersRepository.writeAuditLog(null, {
      actorUserId: actor.user.id,
      actionType: 'CUSTOMER_DOCUMENT_ARCHIVED',
      entityType: 'customer_documents',
      entityId: docId,
      summary: `Archived private customer document #${docId} on customer #${customerId}`,
      ipAddress: reqMeta.ipAddress,
      userAgent: reqMeta.userAgent,
    });
    return { archived: true };
  }

  async listServiceIssues(
    actor: AuthContextData,
    query: Parameters<typeof crmRepository.listServiceIssues>[1],
  ) {
    const data = await crmRepository.listServiceIssues(actor, query);
    return { ...data, page: query.page, limit: query.limit };
  }

  async createServiceIssue(
    actor: AuthContextData,
    input: {
      customerId: number;
      orderId?: number | null;
      category: ServiceIssueCategory;
      subject: string;
      description: string;
      priority: FollowUpPriority;
      assignedStaffId?: number | null;
    },
    meta: { ipAddress: string; userAgent: string },
  ) {
    await this.assertCustomerAccess(actor, input.customerId);
    const created = await crmRepository.createServiceIssue(actor.user.id, {
      ...input,
      subject: sanitizePlainText(input.subject, 200) || input.subject,
      description: sanitizePlainText(input.description, 5000) || input.description,
    });

    await customersRepository.writeAuditLog(null, {
      actorUserId: actor.user.id,
      actionType: 'SERVICE_ISSUE_CREATED',
      entityType: 'customer_service_issues',
      entityId: created.id,
      summary: `Created service issue ${created.issueNumber} (${input.category})`,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return created;
  }

  async updateServiceIssue(
    actor: AuthContextData,
    id: number,
    input: {
      status?: ServiceIssueStatus;
      priority?: FollowUpPriority;
      assignedStaffId?: number | null;
      resolutionNotes?: string | null;
    },
    meta: { ipAddress: string; userAgent: string },
  ) {
    const ok = await crmRepository.updateServiceIssue(actor.user.id, id, {
      ...input,
      resolutionNotes:
        input.resolutionNotes !== undefined
          ? sanitizePlainText(input.resolutionNotes, 4000)
          : undefined,
    });
    if (!ok) {
      throw new AppError('Service issue not found.', 404, 'ISSUE_NOT_FOUND');
    }

    await customersRepository.writeAuditLog(null, {
      actorUserId: actor.user.id,
      actionType: 'SERVICE_ISSUE_UPDATED',
      entityType: 'customer_service_issues',
      entityId: id,
      summary: `Updated service issue #${id}${input.status ? ` (${input.status})` : ''}`,
      newValues: input,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
    return { updated: true };
  }

  async getPortalOverview(actor: AuthContextData) {
    // Ensure a customer row exists for active portal users
    const existing = await ordersRepository.findCustomerByUserId(actor.user.id);
    if (!existing) {
      await crmRepository.getCustomerPortalOverviewAndProfile(actor.user.id);
      return {
        profile: {
          customerId: 0,
          customerCode: 'PENDING',
          customerType: 'individual',
          classificationNameEn: 'Individual Customer',
          classificationNameBn: 'ব্যক্তিগত কাস্টমার',
          displayName: actor.user.fullName,
          companyName: null,
          contactPerson: null,
          phone: actor.user.phone || '',
          alternatePhone: null,
          whatsappNumber: null,
          email: actor.user.email,
          preferredLanguage: actor.user.preferredLanguage,
          preferredChannel: 'portal',
          taxBinTin: null,
          memberSince: new Date().toISOString(),
        },
        summary: {
          totalOrders: 0,
          activeOrders: 0,
          totalQuotes: 0,
          pendingDecisionQuotes: 0,
          totalArtwork: 0,
          awaitingApprovalArtwork: 0,
          unreadNotifications: 0,
        },
        recentOrders: [],
      };
    }
    return crmRepository.getCustomerPortalOverviewAndProfile(actor.user.id);
  }

  async updateOwnPortalProfile(
    actor: AuthContextData,
    input: Parameters<typeof crmRepository.updateOwnPortalProfile>[1],
  ) {
    let phone = input.phone ? normalizeBangladeshPhone(input.phone) : undefined;
    if (phone && !isValidBangladeshPhone(phone)) {
      throw new AppError('Please provide a valid Bangladesh mobile phone number.', 422, 'INVALID_PHONE_FORMAT');
    }

    await crmRepository.updateOwnPortalProfile(actor.user.id, {
      displayName: input.displayName ? sanitizePlainText(input.displayName, 160) ?? undefined : undefined,
      companyName: input.companyName !== undefined ? sanitizePlainText(input.companyName, 191) : undefined,
      contactPerson: input.contactPerson !== undefined ? sanitizePlainText(input.contactPerson, 150) : undefined,
      phone,
      alternatePhone:
        input.alternatePhone !== undefined
          ? input.alternatePhone
            ? normalizeBangladeshPhone(input.alternatePhone)
            : null
          : undefined,
      whatsappNumber:
        input.whatsappNumber !== undefined
          ? input.whatsappNumber
            ? normalizeBangladeshPhone(input.whatsappNumber)
            : null
          : undefined,
      preferredLanguage: input.preferredLanguage,
      preferredChannel: input.preferredChannel,
      taxBinTin: input.taxBinTin !== undefined ? sanitizePlainText(input.taxBinTin, 64) : undefined,
    });

    return this.getPortalOverview(actor);
  }
}

export const crmService = new CrmService();
