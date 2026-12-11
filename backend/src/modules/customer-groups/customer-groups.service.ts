import { AppError } from '../../errors/AppError.js';
import { sanitizePlainText } from '../../utils/sanitizeText.js';
import type { AuthContextData } from '../auth/auth.types.js';
import { customersRepository } from '../customers/customers.repository.js';
import { customerGroupsRepository } from './customer-groups.repository.js';

export class CustomerGroupsService {
  async listGroups() {
    return customerGroupsRepository.listGroups(true);
  }

  async getGroupDetail(id: number) {
    const group = await customerGroupsRepository.getById(id);
    if (!group) {
      throw new AppError('Customer group not found.', 404, 'GROUP_NOT_FOUND');
    }
    const [members, specialPricing] = await Promise.all([
      customerGroupsRepository.listMembers(id),
      customerGroupsRepository.listGroupSpecialPricing(id),
    ]);
    return { group, members, specialPricing };
  }

  async createGroup(
    actor: AuthContextData,
    input: Parameters<typeof customerGroupsRepository.createGroup>[1],
    meta: { ipAddress: string; userAgent: string },
  ) {
    try {
      const id = await customerGroupsRepository.createGroup(actor.user.id, {
        ...input,
        nameEn: sanitizePlainText(input.nameEn, 100) || input.nameEn,
        nameBn: sanitizePlainText(input.nameBn, 100) || input.nameBn,
        description: sanitizePlainText(input.description, 500),
        notes: sanitizePlainText(input.notes, 500),
      });
      await customersRepository.writeAuditLog(null, {
        actorUserId: actor.user.id,
        actionType: 'CUSTOMER_GROUP_CREATED',
        entityType: 'customer_groups',
        entityId: id,
        summary: `Created customer group ${input.groupCode.toUpperCase()} (${input.nameEn})`,
        newValues: input,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });
      return customerGroupsRepository.getById(id);
    } catch (err: unknown) {
      if ((err as { code?: string })?.code === 'ER_DUP_ENTRY') {
        throw new AppError(
          'A customer group with this code already exists.',
          409,
          'DUPLICATE_GROUP_CODE',
        );
      }
      throw err;
    }
  }

  async updateGroup(
    actor: AuthContextData,
    id: number,
    input: Parameters<typeof customerGroupsRepository.updateGroup>[2],
    meta: { ipAddress: string; userAgent: string },
  ) {
    const ok = await customerGroupsRepository.updateGroup(actor.user.id, id, {
      ...input,
      nameEn: input.nameEn ? sanitizePlainText(input.nameEn, 100) ?? undefined : undefined,
      nameBn: input.nameBn ? sanitizePlainText(input.nameBn, 100) ?? undefined : undefined,
      description:
        input.description !== undefined ? sanitizePlainText(input.description, 500) : undefined,
      notes: input.notes !== undefined ? sanitizePlainText(input.notes, 500) : undefined,
    });
    if (!ok) {
      throw new AppError('Customer group not found.', 404, 'GROUP_NOT_FOUND');
    }
    await customersRepository.writeAuditLog(null, {
      actorUserId: actor.user.id,
      actionType: 'CUSTOMER_GROUP_UPDATED',
      entityType: 'customer_groups',
      entityId: id,
      summary: `Updated customer group #${id}`,
      newValues: input,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
    return customerGroupsRepository.getById(id);
  }

  async setArchived(
    actor: AuthContextData,
    id: number,
    archived: boolean,
    meta: { ipAddress: string; userAgent: string },
  ) {
    const ok = await customerGroupsRepository.setArchived(actor.user.id, id, archived);
    if (!ok) {
      throw new AppError('Customer group not found.', 404, 'GROUP_NOT_FOUND');
    }
    await customersRepository.writeAuditLog(null, {
      actorUserId: actor.user.id,
      actionType: archived ? 'CUSTOMER_GROUP_ARCHIVED' : 'CUSTOMER_GROUP_RESTORED',
      entityType: 'customer_groups',
      entityId: id,
      summary: `${archived ? 'Archived' : 'Restored'} customer group #${id}`,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
    return customerGroupsRepository.getById(id);
  }

  async createGroupSpecialPricing(
    actor: AuthContextData,
    groupId: number,
    input: Parameters<typeof customerGroupsRepository.createGroupSpecialPricing>[2],
    meta: { ipAddress: string; userAgent: string },
  ) {
    const group = await customerGroupsRepository.getById(groupId);
    if (!group) {
      throw new AppError('Customer group not found.', 404, 'GROUP_NOT_FOUND');
    }
    const id = await customerGroupsRepository.createGroupSpecialPricing(actor.user.id, groupId, {
      ...input,
      title: sanitizePlainText(input.title, 180) || input.title,
      specialTerms: sanitizePlainText(input.specialTerms, 500),
    });
    await customersRepository.writeAuditLog(null, {
      actorUserId: actor.user.id,
      actionType: 'GROUP_SPECIAL_PRICING_CREATED',
      entityType: 'customer_special_pricing',
      entityId: id,
      summary: `Added special pricing "${input.title}" for group ${group.groupCode}`,
      newValues: input,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
    return {
      id,
      items: await customerGroupsRepository.listGroupSpecialPricing(groupId),
    };
  }
}

export const customerGroupsService = new CustomerGroupsService();
