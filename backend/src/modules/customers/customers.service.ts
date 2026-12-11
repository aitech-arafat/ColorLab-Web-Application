import crypto from 'node:crypto';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { queryRows, withTransaction } from '../../config/database.js';
import { env } from '../../config/env.js';
import { AppError } from '../../errors/AppError.js';
import { allocateNextDocumentNumber } from '../../utils/documentNumbering.js';
import { sendStaffInvitationEmail } from '../../utils/mailer.js';
import { generateOpaqueToken, hashPassword, hashToken } from '../../utils/password.js';
import {
  isValidBangladeshPhone,
  normalizeBangladeshPhone,
  sanitizePlainText,
} from '../../utils/sanitizeText.js';
import type { AuthContextData } from '../auth/auth.types.js';
import {
  canActorAccessCustomerRecord,
  generateCsvContent,
  normalizeImportPhone,
  parseCustomerSpreadsheetUpload,
  scoreDuplicateCustomerMatch,
} from './customers.pure.js';
import { customersRepository } from './customers.repository.js';
import type {
  CustomerImportPreviewRow,
  CustomerNoteRecord,
  CustomerSpecialPricingRecord,
  CustomerStatus,
  CustomerType,
  DuplicateCandidateMatch,
  PaymentTermType,
} from './customers.types.js';

export class CustomersService {
  private async assertScopedAccess(actor: AuthContextData, customerId: number) {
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
        'You do not have permission to access this customer record.',
        403,
        'FORBIDDEN_CUSTOMER_SCOPE',
      );
    }
    return row;
  }

  async listClassifications(includeInactive = true) {
    return customersRepository.listClassifications(includeInactive);
  }

  async createClassification(
    actor: AuthContextData,
    input: {
      classificationKey: string;
      nameEn: string;
      nameBn: string;
      descriptionEn?: string | null;
      descriptionBn?: string | null;
      baseType: CustomerType;
      sortOrder: number;
      isActive: boolean;
    },
    meta: { ipAddress: string; userAgent: string },
  ) {
    try {
      const id = await customersRepository.createClassification(input);
      await customersRepository.writeAuditLog(null, {
        actorUserId: actor.user.id,
        actionType: 'CLASSIFICATION_CREATED',
        entityType: 'customer_classifications',
        entityId: id,
        summary: `Created customer classification ${input.classificationKey}`,
        newValues: input,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
      return { id };
    } catch (err: unknown) {
      if ((err as { code?: string })?.code === 'ER_DUP_ENTRY') {
        throw new AppError(
          'A customer classification with this key already exists.',
          409,
          'DUPLICATE_CLASSIFICATION_KEY',
        );
      }
      throw err;
    }
  }

  async updateClassification(
    actor: AuthContextData,
    id: number,
    input: Partial<{
      nameEn: string;
      nameBn: string;
      descriptionEn: string | null;
      descriptionBn: string | null;
      baseType: CustomerType;
      sortOrder: number;
      isActive: boolean;
    }>,
    meta: { ipAddress: string; userAgent: string },
  ) {
    const updated = await customersRepository.updateClassification(id, input);
    if (!updated) {
      throw new AppError('Customer classification not found.', 404, 'CLASSIFICATION_NOT_FOUND');
    }
    await customersRepository.writeAuditLog(null, {
      actorUserId: actor.user.id,
      actionType: 'CLASSIFICATION_UPDATED',
      entityType: 'customer_classifications',
      entityId: id,
      summary: `Updated customer classification #${id}`,
      newValues: input,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
    return { updated: true };
  }

  async listSalesExecutives() {
    return customersRepository.listSalesExecutives();
  }

  async listCustomers(
    actor: AuthContextData,
    query: Parameters<typeof customersRepository.listCustomers>[1],
  ) {
    const result = await customersRepository.listCustomers(actor, query);
    return {
      ...result,
      page: query.page,
      limit: query.limit,
    };
  }

  async checkDuplicates(input: {
    phone?: string | null;
    whatsappNumber?: string | null;
    email?: string | null;
    companyName?: string | null;
    displayName?: string | null;
    excludeCustomerId?: number;
  }): Promise<DuplicateCandidateMatch[]> {
    const existingList = await customersRepository.findDuplicateCandidatesRaw(input.excludeCustomerId);
    const matches: DuplicateCandidateMatch[] = [];
    for (const row of existingList) {
      const m = scoreDuplicateCustomerMatch(input, row);
      if (m) matches.push(m);
    }
    matches.sort((a, b) => b.score - a.score);
    return matches.slice(0, 10);
  }

  async createCustomer(
    actor: AuthContextData,
    input: Parameters<typeof customersRepository.createCustomer>[1] & {
      ignoreDuplicateWarning?: boolean;
    },
    meta: { ipAddress: string; userAgent: string },
  ) {
    const normalizedPhone = normalizeBangladeshPhone(input.phone);
    if (!isValidBangladeshPhone(normalizedPhone)) {
      throw new AppError(
        'Please provide a valid Bangladesh mobile phone number (01XXXXXXXXX).',
        422,
        'INVALID_PHONE_FORMAT',
      );
    }

    const normalizedWhatsapp = input.whatsappNumber
      ? normalizeBangladeshPhone(input.whatsappNumber)
      : null;

    if (!input.ignoreDuplicateWarning) {
      const duplicates = await this.checkDuplicates({
        phone: normalizedPhone,
        whatsappNumber: normalizedWhatsapp,
        email: input.email ?? null,
        companyName: input.companyName ?? null,
        displayName: input.displayName,
      });
      const highConfidence = duplicates.filter(
        (d) =>
          d.matchReasons.includes('exact_phone') ||
          d.matchReasons.includes('exact_email') ||
          d.matchReasons.includes('exact_whatsapp'),
      );
      if (highConfidence.length > 0) {
        throw new AppError(
          'Potential duplicate customer detected matching phone, WhatsApp, or email. Review existing matches or confirm override.',
          409,
          'DUPLICATE_CUSTOMER_DETECTED',
          { matches: highConfidence },
        );
      }
    }

    const canAssignOthers =
      actor.roles.includes('super_admin') ||
      actor.roles.includes('admin') ||
      actor.roles.includes('manager') ||
      actor.permissions.includes('customers.assign');

    const assignedSalesExecutiveId =
      input.assignedSalesExecutiveId !== undefined
        ? canAssignOthers
          ? input.assignedSalesExecutiveId
          : actor.user.id
        : actor.roles.includes('sales_executive')
          ? actor.user.id
          : null;

    const canSetTerms =
      actor.roles.includes('super_admin') ||
      actor.roles.includes('admin') ||
      actor.permissions.includes('customers.manage_payment_terms');

    const id = await customersRepository.createCustomer(
      actor,
      {
        ...input,
        displayName: sanitizePlainText(input.displayName, 160) || input.displayName,
        companyName: sanitizePlainText(input.companyName, 191),
        contactPerson: sanitizePlainText(input.contactPerson, 150),
        department: sanitizePlainText(input.department, 120),
        designation: sanitizePlainText(input.designation, 120),
        phone: normalizedPhone,
        alternatePhone: input.alternatePhone ? normalizeBangladeshPhone(input.alternatePhone) : null,
        whatsappNumber: normalizedWhatsapp,
        email: input.email ? input.email.trim().toLowerCase() : null,
        assignedSalesExecutiveId,
        paymentTermType: canSetTerms ? input.paymentTermType : 'advance_required',
        paymentDueDays: canSetTerms ? input.paymentDueDays : 0,
        paymentConditions: canSetTerms ? sanitizePlainText(input.paymentConditions, 500) : null,
        internalNotesSummary: sanitizePlainText(input.internalNotesSummary, 500),
      },
      meta,
    );

    const detail = await customersRepository.getCustomerDetail(actor, id);
    return { customer: detail };
  }

  async getCustomerDetail(actor: AuthContextData, customerId: number) {
    await this.assertScopedAccess(actor, customerId);
    const detail = await customersRepository.getCustomerDetail(actor, customerId);
    if (!detail) {
      throw new AppError('Customer profile not found.', 404, 'CUSTOMER_NOT_FOUND');
    }
    return detail;
  }

  async updateCustomer(
    actor: AuthContextData,
    customerId: number,
    input: Parameters<typeof customersRepository.updateCustomer>[2],
    meta: { ipAddress: string; userAgent: string },
  ) {
    await this.assertScopedAccess(actor, customerId);
    const nextPhone = input.phone ? normalizeBangladeshPhone(input.phone) : undefined;
    if (nextPhone && !isValidBangladeshPhone(nextPhone)) {
      throw new AppError(
        'Please provide a valid Bangladesh mobile phone number.',
        422,
        'INVALID_PHONE_FORMAT',
      );
    }

    await customersRepository.updateCustomer(
      actor,
      customerId,
      {
        ...input,
        displayName: input.displayName
          ? sanitizePlainText(input.displayName, 160) ?? input.displayName
          : undefined,
        companyName:
          input.companyName !== undefined ? sanitizePlainText(input.companyName, 191) : undefined,
        contactPerson:
          input.contactPerson !== undefined
            ? sanitizePlainText(input.contactPerson, 150)
            : undefined,
        phone: nextPhone,
        whatsappNumber:
          input.whatsappNumber !== undefined
            ? input.whatsappNumber
              ? normalizeBangladeshPhone(input.whatsappNumber)
              : null
            : undefined,
        email:
          input.email !== undefined
            ? input.email
              ? input.email.trim().toLowerCase()
              : null
            : undefined,
        statusReason:
          input.statusReason !== undefined ? sanitizePlainText(input.statusReason, 500) : undefined,
      },
      meta,
    );

    return this.getCustomerDetail(actor, customerId);
  }

  async archiveCustomer(
    actor: AuthContextData,
    customerId: number,
    reason: string,
    meta: { ipAddress: string; userAgent: string },
  ) {
    await this.assertScopedAccess(actor, customerId);
    await customersRepository.setCustomerArchiveState(
      actor,
      customerId,
      true,
      sanitizePlainText(reason, 500),
      meta,
    );
    return this.getCustomerDetail(actor, customerId);
  }

  async restoreCustomer(
    actor: AuthContextData,
    customerId: number,
    meta: { ipAddress: string; userAgent: string },
  ) {
    await this.assertScopedAccess(actor, customerId);
    await customersRepository.setCustomerArchiveState(actor, customerId, false, null, meta);
    return this.getCustomerDetail(actor, customerId);
  }

  async assignCustomer(
    actor: AuthContextData,
    customerId: number,
    salesExecutiveId: number | null,
    reason: string | null,
    meta: { ipAddress: string; userAgent: string },
  ) {
    await this.assertScopedAccess(actor, customerId);
    if (salesExecutiveId !== null) {
      const userRows = await queryRows<RowDataPacket[]>(
        `SELECT id FROM users WHERE id = ? AND status = 'active' AND deleted_at IS NULL LIMIT 1`,
        [salesExecutiveId],
      );
      if (!userRows[0]) {
        throw new AppError(
          'Selected sales executive user does not exist or is inactive.',
          422,
          'INVALID_ASSIGNEE',
        );
      }
    }

    await customersRepository.assignSalesExecutive(
      actor,
      customerId,
      salesExecutiveId,
      sanitizePlainText(reason, 500),
      meta,
    );
    return this.getCustomerDetail(actor, customerId);
  }

  async executeBulkAction(
    actor: AuthContextData,
    input: {
      customerIds: number[];
      action: 'assign_group' | 'assign_sales_executive' | 'activate' | 'deactivate' | 'archive';
      customerGroupId?: number | null;
      salesExecutiveId?: number | null;
      reason?: string | null;
    },
    meta: { ipAddress: string; userAgent: string },
  ) {
    const canAssign =
      actor.roles.includes('super_admin') || actor.permissions.includes('customers.assign');
    const canArchive =
      actor.roles.includes('super_admin') || actor.permissions.includes('customers.archive');
    const canEdit =
      actor.roles.includes('super_admin') ||
      actor.permissions.includes('customers.update') ||
      actor.permissions.includes('customers.manage');

    if (input.action === 'assign_sales_executive' && !canAssign) {
      throw new AppError('Permission customers.assign is required.', 403, 'FORBIDDEN');
    }
    if (input.action === 'archive' && !canArchive) {
      throw new AppError('Permission customers.archive is required.', 403, 'FORBIDDEN');
    }
    if (
      (input.action === 'assign_group' ||
        input.action === 'activate' ||
        input.action === 'deactivate') &&
      !canEdit
    ) {
      throw new AppError('Permission customers.update is required.', 403, 'FORBIDDEN');
    }

    const updatedIds: number[] = [];
    const failed: Array<{ customerId: number; reason: string }> = [];

    for (const cid of input.customerIds) {
      try {
        await this.assertScopedAccess(actor, cid);
        if (input.action === 'assign_group') {
          await customersRepository.updateCustomer(
            actor,
            cid,
            { customerGroupId: input.customerGroupId ?? null },
            meta,
          );
        } else if (input.action === 'assign_sales_executive') {
          await customersRepository.assignSalesExecutive(
            actor,
            cid,
            input.salesExecutiveId ?? null,
            sanitizePlainText(input.reason, 500),
            meta,
          );
        } else if (input.action === 'activate') {
          await customersRepository.updateCustomer(
            actor,
            cid,
            { status: 'active', statusReason: sanitizePlainText(input.reason, 500) },
            meta,
          );
        } else if (input.action === 'deactivate') {
          await customersRepository.updateCustomer(
            actor,
            cid,
            { status: 'inactive', statusReason: sanitizePlainText(input.reason, 500) },
            meta,
          );
        } else if (input.action === 'archive') {
          await customersRepository.setCustomerArchiveState(
            actor,
            cid,
            true,
            sanitizePlainText(input.reason, 500) || 'Bulk archive',
            meta,
          );
        }
        updatedIds.push(cid);
      } catch (err: unknown) {
        failed.push({
          customerId: cid,
          reason: err instanceof Error ? err.message : 'Operation rejected',
        });
      }
    }

    return {
      action: input.action,
      updatedCount: updatedIds.length,
      failedCount: failed.length,
      updatedIds,
      failed,
    };
  }

  async listContacts(actor: AuthContextData, customerId: number) {
    await this.assertScopedAccess(actor, customerId);
    return customersRepository.listContacts(customerId);
  }

  async createOrUpdateContact(
    actor: AuthContextData,
    customerId: number,
    contactId: number | null,
    input: Parameters<typeof customersRepository.upsertContact>[3],
  ) {
    await this.assertScopedAccess(actor, customerId);
    const id = await customersRepository.upsertContact(actor.user.id, customerId, contactId, {
      ...input,
      fullName: sanitizePlainText(input.fullName, 150) || input.fullName,
      phone: normalizeBangladeshPhone(input.phone),
      alternatePhone: input.alternatePhone ? normalizeBangladeshPhone(input.alternatePhone) : null,
      whatsappNumber: input.whatsappNumber ? normalizeBangladeshPhone(input.whatsappNumber) : null,
      email: input.email ? input.email.trim().toLowerCase() : null,
      notes: sanitizePlainText(input.notes, 500),
    });
    return { id, contacts: await customersRepository.listContacts(customerId) };
  }

  async archiveContact(actor: AuthContextData, customerId: number, contactId: number) {
    await this.assertScopedAccess(actor, customerId);
    const ok = await customersRepository.archiveContact(customerId, contactId);
    if (!ok) {
      throw new AppError('Customer contact not found.', 404, 'CONTACT_NOT_FOUND');
    }
    return { archived: true };
  }

  async listAddresses(actor: AuthContextData, customerId: number) {
    await this.assertScopedAccess(actor, customerId);
    return customersRepository.listAddresses(customerId);
  }

  async saveAddress(
    actor: AuthContextData,
    customerId: number,
    addressId: number | null,
    input: Parameters<typeof customersRepository.saveAddress>[2],
  ) {
    await this.assertScopedAccess(actor, customerId);
    const id = await customersRepository.saveAddress(customerId, addressId, {
      ...input,
      label: sanitizePlainText(input.label, 80) || input.label,
      recipientName: sanitizePlainText(input.recipientName, 150) || input.recipientName,
      recipientPhone: normalizeBangladeshPhone(input.recipientPhone),
      addressLine1: sanitizePlainText(input.addressLine1, 255) || input.addressLine1,
      addressLine2: sanitizePlainText(input.addressLine2, 255),
    });
    return { id, addresses: await customersRepository.listAddresses(customerId) };
  }

  async archiveAddress(actor: AuthContextData, customerId: number, addressId: number) {
    await this.assertScopedAccess(actor, customerId);
    const ok = await customersRepository.archiveAddress(customerId, addressId);
    if (!ok) {
      throw new AppError('Customer address not found.', 404, 'ADDRESS_NOT_FOUND');
    }
    return { archived: true };
  }

  async listNotes(actor: AuthContextData, customerId: number) {
    await this.assertScopedAccess(actor, customerId);
    return customersRepository.listNotes(customerId);
  }

  async createNote(
    actor: AuthContextData,
    customerId: number,
    input: { noteCategory: CustomerNoteRecord['noteCategory']; noteText: string; isInternal: boolean },
  ) {
    await this.assertScopedAccess(actor, customerId);
    const clean = sanitizePlainText(input.noteText, 4000);
    if (!clean) {
      throw new AppError('Note text is required.', 422, 'VALIDATION_ERROR');
    }
    const id = await customersRepository.createNote(actor.user.id, customerId, {
      ...input,
      noteText: clean,
    });
    return { id, notes: await customersRepository.listNotes(customerId) };
  }

  async updateNote(
    actor: AuthContextData,
    customerId: number,
    noteId: number,
    input: { noteCategory?: CustomerNoteRecord['noteCategory']; noteText?: string; isArchived?: boolean },
  ) {
    await this.assertScopedAccess(actor, customerId);
    const ok = await customersRepository.updateNote(actor.user.id, customerId, noteId, {
      ...input,
      noteText: input.noteText ? sanitizePlainText(input.noteText, 4000) ?? undefined : undefined,
    });
    if (!ok) {
      throw new AppError('Customer note not found.', 404, 'NOTE_NOT_FOUND');
    }
    return { notes: await customersRepository.listNotes(customerId) };
  }

  async listSpecialPricing(actor: AuthContextData, customerId: number) {
    await this.assertScopedAccess(actor, customerId);
    return customersRepository.listSpecialPricing(customerId);
  }

  async createSpecialPricing(
    actor: AuthContextData,
    customerId: number,
    input: {
      productId?: number | null;
      categoryId?: number | null;
      arrangementType: CustomerSpecialPricingRecord['arrangementType'];
      title: string;
      discountPercent: number;
      specialTerms?: string | null;
      effectiveFrom?: string;
      effectiveTo?: string | null;
      isActive: boolean;
    },
    meta: { ipAddress: string; userAgent: string },
  ) {
    await this.assertScopedAccess(actor, customerId);
    const id = await customersRepository.createSpecialPricing(actor.user.id, customerId, {
      ...input,
      title: sanitizePlainText(input.title, 180) || input.title,
      specialTerms: sanitizePlainText(input.specialTerms, 500),
    });
    await customersRepository.writeAuditLog(null, {
      actorUserId: actor.user.id,
      actionType: 'CUSTOMER_SPECIAL_PRICING_CREATED',
      entityType: 'customer_special_pricing',
      entityId: id,
      summary: `Configured special pricing "${input.title}" (${input.discountPercent}%) for customer #${customerId}`,
      newValues: input,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
    return { id, items: await customersRepository.listSpecialPricing(customerId) };
  }

  async updatePaymentTerms(
    actor: AuthContextData,
    customerId: number,
    input: { paymentTermType: PaymentTermType; paymentDueDays: number; paymentConditions?: string | null },
    meta: { ipAddress: string; userAgent: string },
  ) {
    const row = await this.assertScopedAccess(actor, customerId);
    if (input.paymentTermType === 'approved_credit' && !row.credit_eligible && row.credit_status !== 'approved') {
      throw new AppError(
        'Cannot assign approved credit payment terms until customer credit eligibility is approved.',
        422,
        'CREDIT_APPROVAL_REQUIRED',
      );
    }
    await customersRepository.updatePaymentTerms(
      actor,
      customerId,
      {
        ...input,
        paymentConditions: sanitizePlainText(input.paymentConditions, 500),
      },
      meta,
    );
    return this.getCustomerDetail(actor, customerId);
  }

  async applyCreditDecision(
    actor: AuthContextData,
    customerId: number,
    input: {
      creditEligible: boolean;
      creditStatus: 'not_applicable' | 'pending_review' | 'approved' | 'restricted' | 'suspended';
      creditLimit: number;
      approvalReference?: string | null;
      restrictionReason?: string | null;
      manualLedgerAcknowledgement: boolean;
    },
    meta: { ipAddress: string; userAgent: string },
  ) {
    await this.assertScopedAccess(actor, customerId);
    if (input.creditStatus === 'approved' && !input.manualLedgerAcknowledgement) {
      throw new AppError(
        'Approving customer credit requires explicit manual review acknowledgement because authoritative double-entry ledgers activate in Phase 12.',
        422,
        'PHASE_12_LEDGER_REQUIRED',
      );
    }
    await customersRepository.applyCreditDecision(
      actor,
      customerId,
      {
        creditEligible: input.creditEligible,
        creditStatus: input.creditStatus,
        creditLimit: input.creditLimit,
        approvalReference: sanitizePlainText(input.approvalReference, 120),
        restrictionReason: sanitizePlainText(input.restrictionReason, 500),
      },
      meta,
    );
    return this.getCustomerDetail(actor, customerId);
  }

  async linkAccount(
    actor: AuthContextData,
    customerId: number,
    input: {
      action: 'link_existing' | 'unlink' | 'send_invitation';
      userId?: number;
      email?: string;
      verificationMethod: string;
      notes?: string | null;
    },
    meta: { ipAddress: string; userAgent: string },
  ) {
    const customerRow = await this.assertScopedAccess(actor, customerId);
    const prevUserId = customerRow.user_id ? Number(customerRow.user_id) : null;

    if (input.action === 'unlink') {
      if (!prevUserId) {
        throw new AppError('This customer profile has no linked online account.', 422, 'NOT_LINKED');
      }
      await withTransaction(async (conn) => {
        await conn.execute(`UPDATE customers SET user_id = NULL, updated_by = ? WHERE id = ?`, [
          actor.user.id,
          customerId,
        ]);
        await conn.execute(
          `INSERT INTO customer_account_link_audit (
             customer_id, previous_user_id, new_user_id, link_action, verification_method, notes, performed_by
           ) VALUES (?, ?, NULL, 'unlinked', ?, ?, ?)`,
          [customerId, prevUserId, input.verificationMethod, sanitizePlainText(input.notes, 500), actor.user.id],
        );
        await customersRepository.writeAuditLog(conn, {
          actorUserId: actor.user.id,
          actionType: 'CUSTOMER_ACCOUNT_UNLINKED',
          entityType: 'customers',
          entityId: customerId,
          summary: `Unlinked portal user #${prevUserId} from customer ${customerRow.customer_code}`,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        });
      });
      return { customer: await this.getCustomerDetail(actor, customerId), invitationEmailSent: false, smtpConfigured: false };
    }

    if (input.action === 'link_existing') {
      const targetUserRows = input.userId
        ? await queryRows<RowDataPacket[]>(
            `SELECT id, full_name, email, status FROM users WHERE id = ? AND deleted_at IS NULL LIMIT 1`,
            [input.userId],
          )
        : input.email
          ? await queryRows<RowDataPacket[]>(
              `SELECT id, full_name, email, status FROM users WHERE email = ? AND deleted_at IS NULL LIMIT 1`,
              [input.email.trim().toLowerCase()],
            )
          : [];

      const targetUser = targetUserRows[0];
      if (!targetUser) {
        throw new AppError('Target portal user account not found.', 404, 'USER_NOT_FOUND');
      }
      if (targetUser.status === 'suspended' || targetUser.status === 'locked') {
        throw new AppError(
          'Cannot link a suspended or locked user account.',
          422,
          'TARGET_USER_INACTIVE',
        );
      }

      const targetUserId = Number(targetUser.id);
      const conflictRows = await queryRows<RowDataPacket[]>(
        `SELECT id, customer_code FROM customers WHERE user_id = ? AND id != ? LIMIT 1`,
        [targetUserId, customerId],
      );
      if (conflictRows[0]) {
        throw new AppError(
          `Portal user is already linked to customer ${conflictRows[0].customer_code}. Merge or unlink cleanly first.`,
          409,
          'USER_ALREADY_LINKED_TO_OTHER_CUSTOMER',
        );
      }

      await withTransaction(async (conn) => {
        await conn.execute(`UPDATE customers SET user_id = ?, updated_by = ? WHERE id = ?`, [
          targetUserId,
          actor.user.id,
          customerId,
        ]);
        await conn.execute(
          `INSERT INTO customer_account_link_audit (
             customer_id, previous_user_id, new_user_id, link_action, verification_method, notes, performed_by
           ) VALUES (?, ?, ?, 'linked', ?, ?, ?)`,
          [
            customerId,
            prevUserId,
            targetUserId,
            input.verificationMethod,
            sanitizePlainText(input.notes, 500),
            actor.user.id,
          ],
        );
        await customersRepository.writeAuditLog(conn, {
          actorUserId: actor.user.id,
          actionType: 'CUSTOMER_ACCOUNT_LINKED',
          entityType: 'customers',
          entityId: customerId,
          summary: `Linked portal user #${targetUserId} (${targetUser.email}) to customer ${customerRow.customer_code}`,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        });
      });

      return {
        customer: await this.getCustomerDetail(actor, customerId),
        invitationEmailSent: false,
        smtpConfigured: false,
      };
    }

    // send_invitation
    const inviteEmail = (input.email || (customerRow.email ? String(customerRow.email) : '')).trim().toLowerCase();
    if (!inviteEmail) {
      throw new AppError(
        'A customer email address is required to send a portal invitation.',
        422,
        'EMAIL_REQUIRED',
      );
    }

    const existingEmailRows = await queryRows<RowDataPacket[]>(
      `SELECT id FROM users WHERE email = ? AND deleted_at IS NULL LIMIT 1`,
      [inviteEmail],
    );
    if (existingEmailRows[0]) {
      throw new AppError(
        'A portal account with this email already exists. Use "Link Existing Account" instead.',
        409,
        'EMAIL_ALREADY_EXISTS',
      );
    }

    const rawToken = generateOpaqueToken(32);
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000);
    const placeholderHash = await hashPassword(generateOpaqueToken(32));

    const newUserId = await withTransaction(async (conn) => {
      const [uRes] = await conn.execute<ResultSetHeader>(
        `INSERT INTO users (uuid, full_name, email, phone, password_hash, status, preferred_language)
         VALUES (?, ?, ?, ?, ?, 'pending_verification', ?)`,
        [
          crypto.randomUUID(),
          String(customerRow.display_name),
          inviteEmail,
          String(customerRow.phone),
          placeholderHash,
          customerRow.preferred_language || 'en',
        ],
      );
      const userId = Number(uRes.insertId);
      await conn.execute(
        `INSERT INTO role_user (user_id, role_id, assigned_by)
         SELECT ?, id, ? FROM roles WHERE role_key = 'customer' LIMIT 1`,
        [userId, actor.user.id],
      );
      await conn.execute(
        `INSERT INTO staff_invitation_tokens (user_id, invited_by, token_hash, expires_at)
         VALUES (?, ?, ?, ?)`,
        [userId, actor.user.id, tokenHash, expiresAt],
      );
      await conn.execute(
        `UPDATE customers SET user_id = ?, email = COALESCE(email, ?), updated_by = ? WHERE id = ?`,
        [userId, inviteEmail, actor.user.id, customerId],
      );
      await conn.execute(
        `INSERT INTO customer_account_link_audit (
           customer_id, previous_user_id, new_user_id, link_action, verification_method, notes, performed_by
         ) VALUES (?, ?, ?, 'invitation_sent', 'portal_invite', ?, ?)`,
        [customerId, prevUserId, userId, sanitizePlainText(input.notes, 500), actor.user.id],
      );
      return userId;
    });

    const mailRes = await sendStaffInvitationEmail({
      to: inviteEmail,
      fullName: String(customerRow.display_name),
      token: rawToken,
      language: (customerRow.preferred_language === 'bn' ? 'bn' : 'en'),
    });

    return {
      customer: await this.getCustomerDetail(actor, customerId),
      invitedUserId: newUserId,
      invitationEmailSent: mailRes.sent,
      smtpConfigured: mailRes.smtpConfigured,
    };
  }

  async getOrders(actor: AuthContextData, customerId: number) {
    await this.assertScopedAccess(actor, customerId);
    const canViewFinancial =
      actor.roles.includes('super_admin') || actor.permissions.includes('customers.view_financial');
    return customersRepository.getCustomerOrders(customerId, canViewFinancial);
  }

  async getQuotations(actor: AuthContextData, customerId: number) {
    await this.assertScopedAccess(actor, customerId);
    const canViewFinancial =
      actor.roles.includes('super_admin') || actor.permissions.includes('customers.view_financial');
    return customersRepository.getCustomerQuotations(customerId, canViewFinancial);
  }

  async getArtwork(actor: AuthContextData, customerId: number) {
    await this.assertScopedAccess(actor, customerId);
    return customersRepository.getCustomerArtworkRequests(customerId);
  }

  async getPaymentsSummary(actor: AuthContextData, customerId: number) {
    await this.assertScopedAccess(actor, customerId);
    return customersRepository.getCustomerPaymentsSummary(customerId);
  }

  async getActivityTimeline(actor: AuthContextData, customerId: number) {
    await this.assertScopedAccess(actor, customerId);
    return customersRepository.getUnifiedActivityTimeline(customerId);
  }

  async previewImport(file: { originalname: string; buffer: Buffer }): Promise<{
    totalRows: number;
    validRows: number;
    duplicateWarningCount: number;
    rows: CustomerImportPreviewRow[];
  }> {
    const parsed = parseCustomerSpreadsheetUpload(
      file.buffer,
      file.originalname,
      env.CUSTOMER_IMPORT_MAX_ROWS,
    );
    const existingList = await customersRepository.findDuplicateCandidatesRaw();

    const previewRows: CustomerImportPreviewRow[] = [];
    let validRows = 0;
    let duplicateWarningCount = 0;

    parsed.rows.forEach((raw, index) => {
      const rowNumber = index + 2;
      const errors: string[] = [];

      const displayName = sanitizePlainText(
        raw.display_name || raw.name || raw.customer_name || raw.company_name || '',
        160,
      );
      if (!displayName || displayName.length < 2) {
        errors.push('Customer display name is required (min 2 chars).');
      }

      const rawPhone = raw.phone || raw.mobile || raw.contact_phone || '';
      const phone = normalizeImportPhone(rawPhone);
      if (!phone) {
        errors.push('Valid Bangladesh phone number (01XXXXXXXXX) is required.');
      }

      const rawEmail = (raw.email || '').trim().toLowerCase();
      if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
        errors.push('Email format is invalid.');
      }

      const typeVal = (raw.customer_type || raw.type || '').trim().toLowerCase();
      const customerType: CustomerType =
        typeVal === 'business' || typeVal === 'corporate' || Boolean(raw.company_name)
          ? 'business'
          : 'individual';

      const normalized = {
        displayName: displayName || '',
        customerType,
        classificationKey: raw.classification_key || raw.classification || null,
        companyName: sanitizePlainText(raw.company_name, 191),
        contactPerson: sanitizePlainText(raw.contact_person, 150),
        phone: phone || rawPhone,
        alternatePhone: raw.alternate_phone ? normalizeImportPhone(raw.alternate_phone) : null,
        whatsappNumber: raw.whatsapp_number ? normalizeImportPhone(raw.whatsapp_number) : null,
        email: rawEmail || null,
        district: sanitizePlainText(raw.district, 100),
        addressLine1: sanitizePlainText(raw.address_line_1 || raw.address, 255),
        taxBinTin: sanitizePlainText(raw.tax_bin_tin || raw.tin || raw.bin, 64),
        customerSource: 'admin_manual' as const,
        preferredLanguage: (raw.preferred_language === 'bn' ? 'bn' : 'en') as 'en' | 'bn',
        paymentTermType: 'advance_required' as PaymentTermType,
      };

      const duplicateMatches =
        errors.length === 0
          ? existingList
              .map((ex) =>
                scoreDuplicateCustomerMatch(
                  {
                    phone: normalized.phone,
                    whatsappNumber: normalized.whatsappNumber,
                    email: normalized.email,
                    companyName: normalized.companyName,
                    displayName: normalized.displayName,
                  },
                  ex,
                ),
              )
              .filter((m): m is DuplicateCandidateMatch => Boolean(m))
              .sort((a, b) => b.score - a.score)
              .slice(0, 3)
          : [];

      const valid = errors.length === 0;
      if (valid) validRows++;
      if (duplicateMatches.length > 0) duplicateWarningCount++;

      previewRows.push({
        rowNumber,
        valid,
        errors,
        duplicateMatches,
        normalized,
      });
    });

    return {
      totalRows: previewRows.length,
      validRows,
      duplicateWarningCount,
      rows: previewRows,
    };
  }

  async confirmImport(
    actor: AuthContextData,
    input: {
      skipDuplicates: boolean;
      rows: Array<{
        displayName: string;
        customerType: CustomerType;
        classificationKey?: string | null;
        companyName?: string | null;
        contactPerson?: string | null;
        phone: string;
        alternatePhone?: string | null;
        whatsappNumber?: string | null;
        email?: string | null;
        district?: string | null;
        addressLine1?: string | null;
        taxBinTin?: string | null;
        customerSource: 'website' | 'walk_in' | 'telephone' | 'whatsapp' | 'email' | 'referral' | 'corporate' | 'institutional' | 'admin_manual';
        preferredLanguage: 'en' | 'bn';
        paymentTermType: PaymentTermType;
      }>;
    },
    meta: { ipAddress: string; userAgent: string },
  ) {
    const classifications = await customersRepository.listClassifications(true);
    const classMap = new Map(classifications.map((c) => [c.classificationKey, c.id]));
    const existingList = await customersRepository.findDuplicateCandidatesRaw();

    const importedIds: number[] = [];
    const skipped: Array<{ displayName: string; phone: string; reason: string }> = [];

    await withTransaction(async (conn) => {
      for (const row of input.rows) {
        const phone = normalizeBangladeshPhone(row.phone);
        if (!isValidBangladeshPhone(phone)) {
          skipped.push({
            displayName: row.displayName,
            phone: row.phone,
            reason: 'Invalid Bangladesh phone format',
          });
          continue;
        }

        if (input.skipDuplicates) {
          const dup = existingList.some(
            (ex) =>
              normalizeBangladeshPhone(ex.phone) === phone ||
              (row.email && ex.email && ex.email.toLowerCase() === row.email.trim().toLowerCase()),
          );
          if (dup) {
            skipped.push({
              displayName: row.displayName,
              phone,
              reason: 'Duplicate phone or email skipped',
            });
            continue;
          }
        }

        const code = await allocateNextDocumentNumber(conn, 'customer');
        const classId = row.classificationKey ? classMap.get(row.classificationKey) ?? null : null;

        const [res] = await conn.execute<ResultSetHeader>(
          `INSERT INTO customers (
             customer_code, customer_type, classification_id, display_name, company_name,
             contact_person, customer_source, assigned_sales_executive_id, phone, alternate_phone,
             whatsapp_number, email, preferred_language, tax_bin_tin, payment_term_type,
             status, created_by, updated_by
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)`,
          [
            code,
            row.customerType,
            classId,
            sanitizePlainText(row.displayName, 160) || row.displayName,
            sanitizePlainText(row.companyName, 191),
            sanitizePlainText(row.contactPerson, 150),
            row.customerSource || 'admin_manual',
            actor.roles.includes('sales_executive') ? actor.user.id : null,
            phone,
            row.alternatePhone ? normalizeBangladeshPhone(row.alternatePhone) : null,
            row.whatsappNumber ? normalizeBangladeshPhone(row.whatsappNumber) : null,
            row.email ? row.email.trim().toLowerCase() : null,
            row.preferredLanguage || 'en',
            sanitizePlainText(row.taxBinTin, 64),
            row.paymentTermType || 'advance_required',
            actor.user.id,
            actor.user.id,
          ],
        );

        const cid = Number(res.insertId);
        importedIds.push(cid);

        if (row.district && row.addressLine1) {
          await conn.execute(
            `INSERT INTO customer_addresses (
               customer_id, address_type, label, recipient_name, recipient_phone,
               address_line_1, district, country, is_default, is_default_billing, is_default_delivery
             ) VALUES (?, 'both', 'Imported Primary', ?, ?, ?, ?, 'Bangladesh', 1, 1, 1)`,
            [
              cid,
              sanitizePlainText(row.contactPerson || row.displayName, 150) || row.displayName,
              phone,
              sanitizePlainText(row.addressLine1, 255) || row.addressLine1,
              sanitizePlainText(row.district, 100) || 'Cumilla',
            ],
          );
        }

        existingList.push({
          id: cid,
          customerCode: code,
          displayName: row.displayName,
          companyName: row.companyName ?? null,
          phone,
          whatsappNumber: row.whatsappNumber ?? null,
          email: row.email ?? null,
          status: 'active' as CustomerStatus,
        });
      }

      await customersRepository.writeAuditLog(conn, {
        actorUserId: actor.user.id,
        actionType: 'CUSTOMERS_IMPORTED',
        entityType: 'customers',
        entityId: `batch-${importedIds.length}`,
        summary: `Imported ${importedIds.length} customer records (${skipped.length} skipped)`,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
    });

    return {
      importedCount: importedIds.length,
      skippedCount: skipped.length,
      importedIds,
      skipped,
    };
  }

  async exportCustomersCsv(
    actor: AuthContextData,
    query: Parameters<typeof customersRepository.listCustomers>[1] & { columns?: string },
    meta: { ipAddress: string; userAgent: string },
  ) {
    const canViewFinancial =
      actor.roles.includes('super_admin') || actor.permissions.includes('customers.view_financial');

    const { items } = await customersRepository.listCustomers(actor, {
      ...query,
      page: 1,
      limit: 5000,
    });

    const allColumns: Array<{ key: string; header: string; financial?: boolean }> = [
      { key: 'customerCode', header: 'Customer Code' },
      { key: 'displayName', header: 'Display Name' },
      { key: 'customerType', header: 'Type' },
      { key: 'classificationNameEn', header: 'Classification' },
      { key: 'companyName', header: 'Company / Institution' },
      { key: 'contactPerson', header: 'Contact Person' },
      { key: 'phone', header: 'Phone' },
      { key: 'whatsappNumber', header: 'WhatsApp' },
      { key: 'email', header: 'Email' },
      { key: 'primaryDistrict', header: 'District' },
      { key: 'customerGroupNameEn', header: 'Customer Group' },
      { key: 'assignedSalesExecutiveName', header: 'Sales Executive' },
      { key: 'status', header: 'Status' },
      { key: 'ordersCount', header: 'Orders Count' },
      { key: 'totalOrderValue', header: 'Order Value (BDT)', financial: true },
      { key: 'unpaidOrderAmount', header: 'Unpaid Orders (BDT)', financial: true },
      { key: 'createdAt', header: 'Created At' },
    ];

    const requestedCols = query.columns
      ? new Set(
          query.columns
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        )
      : null;

    const activeCols = allColumns.filter((c) => {
      if (c.financial && !canViewFinancial) return false;
      if (requestedCols && requestedCols.size > 0) return requestedCols.has(c.key);
      return true;
    });

    const csv = generateCsvContent(
      activeCols,
      items.map((it) => ({ ...it })),
    );

    await customersRepository.writeAuditLog(null, {
      actorUserId: actor.user.id,
      actionType: 'CUSTOMERS_EXPORTED',
      entityType: 'customers',
      entityId: `export-${items.length}`,
      summary: `Exported ${items.length} customer records to CSV`,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    return { csv, count: items.length };
  }
}

export const customersService = new CustomersService();
