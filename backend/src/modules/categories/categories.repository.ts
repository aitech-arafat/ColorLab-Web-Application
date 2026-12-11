import type { PoolConnection, RowDataPacket } from 'mysql2/promise';
import {
  executeWithConnection,
  queryRows,
  queryWithConnection,
  withTransaction,
} from '../../config/database.js';
import { AppError } from '../../errors/AppError.js';
import { redactSensitiveData } from '../../utils/password.js';
import type { AuthContextData } from '../auth/auth.types.js';
import type {
  AdminCategoryRecord,
  AdminCategoryTreeNode,
  CreateCategoryInput,
  UpdateCategoryInput,
} from './categories.types.js';

interface CategoryDbRow extends RowDataPacket {
  id: number | string;
  parent_id: number | string | null;
  parent_slug: string | null;
  parent_name_en: string | null;
  parent_name_bn: string | null;
  slug: string;
  name_en: string;
  name_bn: string;
  description_en: string | null;
  description_bn: string | null;
  image_path: string | null;
  icon_name: string | null;
  sort_order: number;
  is_featured: number;
  show_in_nav: number;
  show_in_home: number;
  is_active: number;
  seo_title: string | null;
  seo_description: string | null;
  product_count: number | string;
  active_product_count: number | string;
  child_count: number | string;
  created_at: string | Date;
  updated_at: string | Date;
  deleted_at: string | Date | null;
}

interface HierarchyRow extends RowDataPacket {
  id: number | string;
  parent_id: number | string | null;
  deleted_at: string | Date | null;
}

interface CountRow extends RowDataPacket {
  cnt: number | string;
}

function toIso(val: string | Date | null): string | null {
  if (!val) return null;
  return new Date(val).toISOString();
}

function mapCategoryRow(row: CategoryDbRow): AdminCategoryRecord {
  return {
    id: Number(row.id),
    parentId: row.parent_id ? Number(row.parent_id) : null,
    parentSlug: row.parent_slug ?? null,
    parentNameEn: row.parent_name_en ?? null,
    parentNameBn: row.parent_name_bn ?? null,
    slug: row.slug,
    nameEn: row.name_en,
    nameBn: row.name_bn,
    descriptionEn: row.description_en ?? null,
    descriptionBn: row.description_bn ?? null,
    imagePath: row.image_path ?? null,
    iconName: row.icon_name ?? null,
    sortOrder: Number(row.sort_order ?? 0),
    isFeatured: Boolean(row.is_featured),
    showInNav: Boolean(row.show_in_nav),
    showInHome: Boolean(row.show_in_home),
    isActive: Boolean(row.is_active),
    seoTitle: row.seo_title ?? null,
    seoDescription: row.seo_description ?? null,
    productCount: Number(row.product_count ?? 0),
    activeProductCount: Number(row.active_product_count ?? 0),
    childCount: Number(row.child_count ?? 0),
    createdAt: toIso(row.created_at) ?? '',
    updatedAt: toIso(row.updated_at) ?? '',
    deletedAt: toIso(row.deleted_at),
  };
}

export function buildCategoryTree(items: AdminCategoryRecord[]): AdminCategoryTreeNode[] {
  const nodeMap = new Map<number, AdminCategoryTreeNode>();
  for (const item of items) {
    nodeMap.set(item.id, { ...item, children: [] });
  }

  const roots: AdminCategoryTreeNode[] = [];
  for (const item of items) {
    const node = nodeMap.get(item.id)!;
    if (item.parentId && nodeMap.has(item.parentId) && item.parentId !== item.id) {
      nodeMap.get(item.parentId)!.children.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}

export function assertNoCategoryCycle(
  categoryId: number,
  candidateParentId: number | null,
  parentLookup: Map<number, { parentId: number | null; deletedAt: string | Date | null }>,
): void {
  if (candidateParentId === null) return;
  if (candidateParentId === categoryId) {
    throw new AppError(
      'A category cannot be assigned as its own parent.',
      400,
      'CIRCULAR_CATEGORY_HIERARCHY',
    );
  }
  const targetParent = parentLookup.get(candidateParentId);
  if (!targetParent || targetParent.deletedAt) {
    throw new AppError(
      'Selected parent category does not exist or is archived.',
      400,
      'INVALID_PARENT_CATEGORY',
    );
  }

  let current: number | null = candidateParentId;
  const visited = new Set<number>([categoryId]);
  while (current !== null) {
    if (visited.has(current)) {
      throw new AppError(
        'Circular category hierarchy detected. Choose a valid parent category.',
        400,
        'CIRCULAR_CATEGORY_HIERARCHY',
      );
    }
    visited.add(current);
    const node = parentLookup.get(current);
    current = node?.parentId ?? null;
  }
}

export class CategoriesRepository {
  private async writeAuditLog(
    conn: PoolConnection,
    actor: AuthContextData,
    actionType: string,
    entityId: number | string,
    summary: string,
    oldValues: unknown,
    newValues: unknown,
    meta: { ipAddress: string; userAgent: string },
  ): Promise<void> {
    await executeWithConnection(
      conn,
      `INSERT INTO system_audit_logs (
        actor_user_id, module_key, action_type, entity_type, entity_id,
        summary, old_values_json, new_values_json, ip_address, user_agent
      ) VALUES (?, 'product_management', ?, 'category', ?, ?, ?, ?, ?, ?)`,
      [
        actor.user.id,
        actionType,
        String(entityId),
        summary,
        oldValues ? JSON.stringify(redactSensitiveData(oldValues)) : null,
        newValues ? JSON.stringify(redactSensitiveData(newValues)) : null,
        meta.ipAddress,
        meta.userAgent.slice(0, 500),
      ],
    );
  }

  async listCategories(params: {
    q?: string;
    status?: 'all' | 'active' | 'inactive' | 'archived';
    parentId?: number;
  }): Promise<{ items: AdminCategoryRecord[]; tree: AdminCategoryTreeNode[] }> {
    const conditions: string[] = [];
    const args: (string | number)[] = [];

    if (params.status === 'active') {
      conditions.push('c.deleted_at IS NULL AND c.is_active = 1');
    } else if (params.status === 'inactive') {
      conditions.push('c.deleted_at IS NULL AND c.is_active = 0');
    } else if (params.status === 'archived') {
      conditions.push('c.deleted_at IS NOT NULL');
    }

    if (params.parentId !== undefined) {
      conditions.push('c.parent_id = ?');
      args.push(params.parentId);
    }

    if (params.q && params.q.trim()) {
      const pattern = `%${params.q.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
      conditions.push('(c.name_en LIKE ? OR c.name_bn LIKE ? OR c.slug LIKE ?)');
      args.push(pattern, pattern, pattern);
    }

    const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const rows = await queryRows<CategoryDbRow[]>(
      `SELECT
         c.id,
         c.parent_id,
         parent_cat.slug AS parent_slug,
         parent_cat.name_en AS parent_name_en,
         parent_cat.name_bn AS parent_name_bn,
         c.slug,
         c.name_en,
         c.name_bn,
         c.description_en,
         c.description_bn,
         c.image_path,
         c.icon_name,
         c.sort_order,
         c.is_featured,
         c.show_in_nav,
         c.show_in_home,
         c.is_active,
         c.seo_title,
         c.seo_description,
         c.created_at,
         c.updated_at,
         c.deleted_at,
         (
           SELECT COUNT(*) FROM products p
           WHERE (p.category_id = c.id OR p.subcategory_id = c.id)
             AND p.status <> 'archived' AND p.deleted_at IS NULL
         ) AS product_count,
         (
           SELECT COUNT(*) FROM products p
           WHERE (p.category_id = c.id OR p.subcategory_id = c.id)
             AND p.status = 'active' AND p.deleted_at IS NULL
         ) AS active_product_count,
         (
           SELECT COUNT(*) FROM categories child_c
           WHERE child_c.parent_id = c.id AND child_c.deleted_at IS NULL
         ) AS child_count
       FROM categories c
       LEFT JOIN categories parent_cat ON parent_cat.id = c.parent_id
       ${whereSql}
       ORDER BY COALESCE(c.parent_id, 0) ASC, c.sort_order ASC, c.id ASC`,
      args,
    );

    const items = rows.map(mapCategoryRow);
    return {
      items,
      tree: buildCategoryTree(items),
    };
  }

  async getCategoryById(id: number): Promise<AdminCategoryRecord | null> {
    const rows = await queryRows<CategoryDbRow[]>(
      `SELECT
         c.id,
         c.parent_id,
         parent_cat.slug AS parent_slug,
         parent_cat.name_en AS parent_name_en,
         parent_cat.name_bn AS parent_name_bn,
         c.slug,
         c.name_en,
         c.name_bn,
         c.description_en,
         c.description_bn,
         c.image_path,
         c.icon_name,
         c.sort_order,
         c.is_featured,
         c.show_in_nav,
         c.show_in_home,
         c.is_active,
         c.seo_title,
         c.seo_description,
         c.created_at,
         c.updated_at,
         c.deleted_at,
         (
           SELECT COUNT(*) FROM products p
           WHERE (p.category_id = c.id OR p.subcategory_id = c.id)
             AND p.status <> 'archived' AND p.deleted_at IS NULL
         ) AS product_count,
         (
           SELECT COUNT(*) FROM products p
           WHERE (p.category_id = c.id OR p.subcategory_id = c.id)
             AND p.status = 'active' AND p.deleted_at IS NULL
         ) AS active_product_count,
         (
           SELECT COUNT(*) FROM categories child_c
           WHERE child_c.parent_id = c.id AND child_c.deleted_at IS NULL
         ) AS child_count
       FROM categories c
       LEFT JOIN categories parent_cat ON parent_cat.id = c.parent_id
       WHERE c.id = ?
       LIMIT 1`,
      [id],
    );
    return rows[0] ? mapCategoryRow(rows[0]) : null;
  }

  async createCategory(
    actor: AuthContextData,
    input: CreateCategoryInput,
    meta: { ipAddress: string; userAgent: string },
  ): Promise<AdminCategoryRecord> {
    const createdId = await withTransaction(async (conn) => {
      const dupSlug = await queryWithConnection<RowDataPacket[]>(
        conn,
        'SELECT id FROM categories WHERE slug = ? LIMIT 1',
        [input.slug],
      );
      if (dupSlug.length > 0) {
        throw new AppError('A category with this slug already exists.', 409, 'DUPLICATE_CATEGORY_SLUG');
      }

      if (input.parentId !== null) {
        const parentRows = await queryWithConnection<HierarchyRow[]>(
          conn,
          'SELECT id, parent_id, deleted_at FROM categories WHERE id = ? LIMIT 1',
          [input.parentId],
        );
        if (parentRows.length === 0 || parentRows[0].deleted_at) {
          throw new AppError(
            'Selected parent category does not exist or is archived.',
            400,
            'INVALID_PARENT_CATEGORY',
          );
        }
      }

      const res = await executeWithConnection(
        conn,
        `INSERT INTO categories (
          parent_id, slug, name_en, name_bn, description_en, description_bn,
          icon_name, sort_order, is_featured, show_in_nav, show_in_home,
          is_active, seo_title, seo_description
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          input.parentId,
          input.slug,
          input.nameEn,
          input.nameBn,
          input.descriptionEn,
          input.descriptionBn,
          input.iconName,
          input.sortOrder,
          input.isFeatured ? 1 : 0,
          input.showInNav ? 1 : 0,
          input.showInHome ? 1 : 0,
          input.isActive ? 1 : 0,
          input.seoTitle,
          input.seoDescription,
        ],
      );

      const categoryId = Number(res.insertId);
      await this.writeAuditLog(
        conn,
        actor,
        'CATEGORY_CREATED',
        categoryId,
        `Created category ${input.nameEn} (${input.slug})`,
        null,
        input,
        meta,
      );
      return categoryId;
    });

    const record = await this.getCategoryById(createdId);
    if (!record) throw new AppError('Category could not be loaded after creation.', 500);
    return record;
  }

  async updateCategory(
    actor: AuthContextData,
    categoryId: number,
    input: UpdateCategoryInput,
    meta: { ipAddress: string; userAgent: string },
  ): Promise<AdminCategoryRecord> {
    await withTransaction(async (conn) => {
      const existingRows = await queryWithConnection<CategoryDbRow[]>(
        conn,
        `SELECT id, parent_id, slug, name_en, name_bn, description_en, description_bn,
                image_path, icon_name, sort_order, is_featured, show_in_nav, show_in_home,
                is_active, seo_title, seo_description, deleted_at
         FROM categories WHERE id = ? LIMIT 1`,
        [categoryId],
      );
      if (existingRows.length === 0) {
        throw new AppError('Category not found.', 404, 'CATEGORY_NOT_FOUND');
      }
      const existing = existingRows[0];

      if (input.slug && input.slug !== existing.slug) {
        const dup = await queryWithConnection<RowDataPacket[]>(
          conn,
          'SELECT id FROM categories WHERE slug = ? AND id <> ? LIMIT 1',
          [input.slug, categoryId],
        );
        if (dup.length > 0) {
          throw new AppError('Another category already uses this slug.', 409, 'DUPLICATE_CATEGORY_SLUG');
        }
      }

      if (input.parentId !== undefined) {
        const allNodes = await queryWithConnection<HierarchyRow[]>(
          conn,
          'SELECT id, parent_id, deleted_at FROM categories',
        );
        const lookup = new Map<number, { parentId: number | null; deletedAt: string | Date | null }>();
        for (const node of allNodes) {
          lookup.set(Number(node.id), {
            parentId: node.parent_id ? Number(node.parent_id) : null,
            deletedAt: node.deleted_at,
          });
        }
        assertNoCategoryCycle(categoryId, input.parentId, lookup);
      }

      const nextValues = {
        parentId: input.parentId !== undefined ? input.parentId : existing.parent_id ? Number(existing.parent_id) : null,
        slug: input.slug ?? existing.slug,
        nameEn: input.nameEn ?? existing.name_en,
        nameBn: input.nameBn ?? existing.name_bn,
        descriptionEn: input.descriptionEn !== undefined ? input.descriptionEn : existing.description_en,
        descriptionBn: input.descriptionBn !== undefined ? input.descriptionBn : existing.description_bn,
        iconName: input.iconName !== undefined ? input.iconName : existing.icon_name,
        sortOrder: input.sortOrder ?? Number(existing.sort_order),
        isFeatured: input.isFeatured !== undefined ? input.isFeatured : Boolean(existing.is_featured),
        showInNav: input.showInNav !== undefined ? input.showInNav : Boolean(existing.show_in_nav),
        showInHome: input.showInHome !== undefined ? input.showInHome : Boolean(existing.show_in_home),
        isActive: input.isActive !== undefined ? input.isActive : Boolean(existing.is_active),
        seoTitle: input.seoTitle !== undefined ? input.seoTitle : existing.seo_title,
        seoDescription: input.seoDescription !== undefined ? input.seoDescription : existing.seo_description,
      };

      await executeWithConnection(
        conn,
        `UPDATE categories SET
          parent_id = ?, slug = ?, name_en = ?, name_bn = ?,
          description_en = ?, description_bn = ?, icon_name = ?,
          sort_order = ?, is_featured = ?, show_in_nav = ?,
          show_in_home = ?, is_active = ?, seo_title = ?, seo_description = ?
         WHERE id = ?`,
        [
          nextValues.parentId,
          nextValues.slug,
          nextValues.nameEn,
          nextValues.nameBn,
          nextValues.descriptionEn,
          nextValues.descriptionBn,
          nextValues.iconName,
          nextValues.sortOrder,
          nextValues.isFeatured ? 1 : 0,
          nextValues.showInNav ? 1 : 0,
          nextValues.showInHome ? 1 : 0,
          nextValues.isActive ? 1 : 0,
          nextValues.seoTitle,
          nextValues.seoDescription,
          categoryId,
        ],
      );

      await this.writeAuditLog(
        conn,
        actor,
        'CATEGORY_UPDATED',
        categoryId,
        `Updated category ${nextValues.nameEn} (${nextValues.slug})`,
        {
          parentId: existing.parent_id,
          slug: existing.slug,
          nameEn: existing.name_en,
          isActive: Boolean(existing.is_active),
        },
        nextValues,
        meta,
      );
    });

    const updated = await this.getCategoryById(categoryId);
    if (!updated) throw new AppError('Category not found.', 404, 'CATEGORY_NOT_FOUND');
    return updated;
  }

  async reorderCategories(
    actor: AuthContextData,
    items: { id: number; sortOrder: number; parentId?: number | null }[],
    meta: { ipAddress: string; userAgent: string },
  ): Promise<void> {
    await withTransaction(async (conn) => {
      const allNodes = await queryWithConnection<HierarchyRow[]>(
        conn,
        'SELECT id, parent_id, deleted_at FROM categories',
      );
      const lookup = new Map<number, { parentId: number | null; deletedAt: string | Date | null }>();
      for (const node of allNodes) {
        lookup.set(Number(node.id), {
          parentId: node.parent_id ? Number(node.parent_id) : null,
          deletedAt: node.deleted_at,
        });
      }

      for (const entry of items) {
        const current = lookup.get(entry.id);
        if (!current) {
          throw new AppError(`Category #${entry.id} not found.`, 404, 'CATEGORY_NOT_FOUND');
        }
        if (entry.parentId !== undefined) {
          assertNoCategoryCycle(entry.id, entry.parentId, lookup);
          current.parentId = entry.parentId;
        }
      }

      for (const entry of items) {
        if (entry.parentId !== undefined) {
          await executeWithConnection(
            conn,
            'UPDATE categories SET sort_order = ?, parent_id = ? WHERE id = ?',
            [entry.sortOrder, entry.parentId, entry.id],
          );
        } else {
          await executeWithConnection(
            conn,
            'UPDATE categories SET sort_order = ? WHERE id = ?',
            [entry.sortOrder, entry.id],
          );
        }
      }

      await this.writeAuditLog(
        conn,
        actor,
        'CATEGORIES_REORDERED',
        'batch',
        `Reordered ${items.length} category entries`,
        null,
        { items },
        meta,
      );
    });
  }

  async archiveCategory(
    actor: AuthContextData,
    categoryId: number,
    meta: { ipAddress: string; userAgent: string },
  ): Promise<void> {
    await withTransaction(async (conn) => {
      const rows = await queryWithConnection<CategoryDbRow[]>(
        conn,
        'SELECT id, slug, name_en, deleted_at FROM categories WHERE id = ? LIMIT 1',
        [categoryId],
      );
      if (rows.length === 0) {
        throw new AppError('Category not found.', 404, 'CATEGORY_NOT_FOUND');
      }
      if (rows[0].deleted_at) {
        throw new AppError('Category is already archived.', 400, 'CATEGORY_ALREADY_ARCHIVED');
      }

      const [prodRefs, childRefs] = await Promise.all([
        queryWithConnection<CountRow[]>(
          conn,
          `SELECT COUNT(*) AS cnt FROM products
           WHERE (category_id = ? OR subcategory_id = ?) AND deleted_at IS NULL AND status <> 'archived'`,
          [categoryId, categoryId],
        ),
        queryWithConnection<CountRow[]>(
          conn,
          `SELECT COUNT(*) AS cnt FROM categories
           WHERE parent_id = ? AND deleted_at IS NULL`,
          [categoryId],
        ),
      ]);

      if (Number(childRefs[0]?.cnt ?? 0) > 0) {
        throw new AppError(
          'Cannot archive a category that still contains active or draft subcategories.',
          409,
          'CATEGORY_HAS_SUBCATEGORIES',
        );
      }

      if (Number(prodRefs[0]?.cnt ?? 0) > 0) {
        throw new AppError(
          'Cannot archive a category that has non-archived products. Reassign or archive those products first.',
          409,
          'CATEGORY_HAS_PRODUCTS',
        );
      }

      await executeWithConnection(
        conn,
        `UPDATE categories SET is_active = 0, deleted_at = UTC_TIMESTAMP() WHERE id = ?`,
        [categoryId],
      );

      await this.writeAuditLog(
        conn,
        actor,
        'CATEGORY_ARCHIVED',
        categoryId,
        `Archived category ${rows[0].name_en} (${rows[0].slug})`,
        { isActive: true },
        { archived: true },
        meta,
      );
    });
  }

  async restoreCategory(
    actor: AuthContextData,
    categoryId: number,
    meta: { ipAddress: string; userAgent: string },
  ): Promise<AdminCategoryRecord> {
    await withTransaction(async (conn) => {
      const rows = await queryWithConnection<CategoryDbRow[]>(
        conn,
        'SELECT id, parent_id, slug, name_en, deleted_at FROM categories WHERE id = ? LIMIT 1',
        [categoryId],
      );
      if (rows.length === 0) {
        throw new AppError('Category not found.', 404, 'CATEGORY_NOT_FOUND');
      }
      const cat = rows[0];
      if (!cat.deleted_at) {
        throw new AppError('Category is not archived.', 400, 'CATEGORY_NOT_ARCHIVED');
      }

      let nextParentId = cat.parent_id ? Number(cat.parent_id) : null;
      if (nextParentId !== null) {
        const parentRows = await queryWithConnection<HierarchyRow[]>(
          conn,
          'SELECT id, deleted_at FROM categories WHERE id = ? LIMIT 1',
          [nextParentId],
        );
        if (parentRows.length === 0 || parentRows[0].deleted_at) {
          nextParentId = null;
        }
      }

      await executeWithConnection(
        conn,
        `UPDATE categories SET deleted_at = NULL, parent_id = ?, is_active = 1 WHERE id = ?`,
        [nextParentId, categoryId],
      );

      await this.writeAuditLog(
        conn,
        actor,
        'CATEGORY_RESTORED',
        categoryId,
        `Restored category ${cat.name_en} (${cat.slug})`,
        { archived: true },
        { archived: false, parentId: nextParentId },
        meta,
      );
    });

    const restored = await this.getCategoryById(categoryId);
    if (!restored) throw new AppError('Category not found.', 404, 'CATEGORY_NOT_FOUND');
    return restored;
  }

  async updateCategoryImage(
    actor: AuthContextData,
    categoryId: number,
    imagePath: string | null,
    meta: { ipAddress: string; userAgent: string },
  ): Promise<{ previousImagePath: string | null; category: AdminCategoryRecord }> {
    const previousImagePath = await withTransaction(async (conn) => {
      const rows = await queryWithConnection<CategoryDbRow[]>(
        conn,
        'SELECT id, name_en, image_path FROM categories WHERE id = ? LIMIT 1',
        [categoryId],
      );
      if (rows.length === 0) {
        throw new AppError('Category not found.', 404, 'CATEGORY_NOT_FOUND');
      }
      const prev = rows[0].image_path ?? null;

      await executeWithConnection(
        conn,
        'UPDATE categories SET image_path = ? WHERE id = ?',
        [imagePath, categoryId],
      );

      await this.writeAuditLog(
        conn,
        actor,
        imagePath ? 'CATEGORY_IMAGE_UPDATED' : 'CATEGORY_IMAGE_REMOVED',
        categoryId,
        `${imagePath ? 'Updated' : 'Removed'} image for category ${rows[0].name_en}`,
        { imagePath: prev },
        { imagePath },
        meta,
      );
      return prev;
    });

    const category = await this.getCategoryById(categoryId);
    if (!category) throw new AppError('Category not found.', 404, 'CATEGORY_NOT_FOUND');
    return { previousImagePath, category };
  }
}

export const categoriesRepository = new CategoriesRepository();
