import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { RowDataPacket } from 'mysql2/promise';
import { executeStatement, queryRows, withTransaction, executeWithConnection } from '../../config/database.js';
import { AppError } from '../../errors/AppError.js';
import { redactSensitiveData } from '../../utils/password.js';
import type { AuthContextData } from '../auth/auth.types.js';
import type { MediaAssetSummary, MediaScope, StoredMediaAsset } from './media.types.js';
import {
  getMediaBaseDir,
  resolveSafeMediaFilePath,
  sanitizeMediaScope,
  validateImageBuffer,
} from './media.validator.js';

interface MediaAssetRow extends RowDataPacket {
  id: string | number;
  storage_scope: MediaScope;
  file_name: string;
  relative_path: string;
  thumbnail_relative_path: string | null;
  mime_type: string;
  file_size_bytes: number;
  width_px: number;
  height_px: number;
  entity_type: string | null;
  entity_id: string | number | null;
  is_orphaned: number;
  created_at: string | Date;
}

interface CountRow extends RowDataPacket {
  cnt: number | string;
}

export class MediaService {
  async ensureDirectories(): Promise<void> {
    const baseDir = getMediaBaseDir();
    await Promise.all([
      fs.mkdir(path.join(baseDir, 'products'), { recursive: true }),
      fs.mkdir(path.join(baseDir, 'categories'), { recursive: true }),
      fs.mkdir(path.join(baseDir, 'thumbnails'), { recursive: true }),
    ]);
  }

  publicUrlToRelativePath(urlOrPath: string | null | undefined): {
    scope: MediaScope;
    fileName: string;
    relativePath: string;
  } | null {
    if (!urlOrPath) return null;
    const prefix = '/api/v1/media/public/';
    let tail = urlOrPath.trim();
    if (tail.startsWith(prefix)) {
      tail = tail.slice(prefix.length);
    }
    const parts = tail.split('/');
    if (parts.length !== 2) return null;
    try {
      const resolved = resolveSafeMediaFilePath(parts[0], parts[1]);
      return {
        scope: resolved.scope,
        fileName: resolved.fileName,
        relativePath: resolved.relativePath,
      };
    } catch {
      return null;
    }
  }

  async saveUploadedImage(params: {
    scope: 'products' | 'categories';
    mainBuffer: Buffer;
    thumbnailBuffer?: Buffer;
    entityType: 'product' | 'category';
    entityId: number;
    uploadedBy: number;
  }): Promise<StoredMediaAsset> {
    const scope = sanitizeMediaScope(params.scope) as 'products' | 'categories';
    const mainInfo = validateImageBuffer(params.mainBuffer);

    let thumbInfo: ReturnType<typeof validateImageBuffer> | null = null;
    if (params.thumbnailBuffer && params.thumbnailBuffer.length > 0) {
      thumbInfo = validateImageBuffer(params.thumbnailBuffer, {
        maxBytes: 1024 * 1024,
        maxWidth: 640,
        maxHeight: 640,
      });
    }

    await this.ensureDirectories();

    const fileId = crypto.randomUUID();
    const mainFileName = `${fileId}.${mainInfo.ext}`;
    const mainTarget = resolveSafeMediaFilePath(scope, mainFileName);

    let thumbTarget: ReturnType<typeof resolveSafeMediaFilePath> | null = null;
    if (thumbInfo) {
      const thumbFileName = `${fileId}.${thumbInfo.ext}`;
      thumbTarget = resolveSafeMediaFilePath('thumbnails', thumbFileName);
    }

    await fs.writeFile(mainTarget.fullPath, params.mainBuffer, { mode: 0o644 });
    if (thumbTarget && params.thumbnailBuffer) {
      try {
        await fs.writeFile(thumbTarget.fullPath, params.thumbnailBuffer, { mode: 0o644 });
      } catch (err) {
        await fs.rm(mainTarget.fullPath, { force: true }).catch(() => undefined);
        throw err;
      }
    }

    try {
      const insertRes = await executeStatement(
        `INSERT INTO media_assets (
          storage_scope, file_name, relative_path, thumbnail_relative_path,
          mime_type, file_size_bytes, width_px, height_px, sha256_hash,
          entity_type, entity_id, is_orphaned, uploaded_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
        [
          mainTarget.scope,
          mainTarget.fileName,
          mainTarget.relativePath,
          thumbTarget ? thumbTarget.relativePath : null,
          mainInfo.mimeType,
          mainInfo.sizeBytes,
          mainInfo.width,
          mainInfo.height,
          mainInfo.sha256Hash,
          params.entityType,
          params.entityId,
          params.uploadedBy,
        ],
      );

      return {
        assetId: Number(insertRes.insertId),
        scope: mainTarget.scope,
        fileName: mainTarget.fileName,
        relativePath: mainTarget.relativePath,
        publicUrl: mainTarget.publicUrl,
        thumbnailRelativePath: thumbTarget ? thumbTarget.relativePath : null,
        thumbnailPublicUrl: thumbTarget ? thumbTarget.publicUrl : mainTarget.publicUrl,
        mimeType: mainInfo.mimeType,
        fileSizeBytes: mainInfo.sizeBytes,
        widthPx: mainInfo.width,
        heightPx: mainInfo.height,
        sha256Hash: mainInfo.sha256Hash,
      };
    } catch (err) {
      await fs.rm(mainTarget.fullPath, { force: true }).catch(() => undefined);
      if (thumbTarget) {
        await fs.rm(thumbTarget.fullPath, { force: true }).catch(() => undefined);
      }
      throw err;
    }
  }

  async resolvePublicMediaFile(scopeParam: string, filenameParam: string): Promise<{
    fullPath: string;
    mimeType: string;
    sizeBytes: number;
  }> {
    const resolved = resolveSafeMediaFilePath(scopeParam, filenameParam);

    let stat;
    try {
      stat = await fs.stat(resolved.fullPath);
    } catch {
      throw new AppError('Media asset not found.', 404, 'MEDIA_NOT_FOUND');
    }

    if (!stat.isFile()) {
      throw new AppError('Media asset not found.', 404, 'MEDIA_NOT_FOUND');
    }

    return {
      fullPath: resolved.fullPath,
      mimeType: resolved.mimeType,
      sizeBytes: stat.size,
    };
  }

  async deleteMediaUrlIfUnreferenced(
    publicUrl: string | null | undefined,
    thumbnailUrl?: string | null | undefined,
  ): Promise<void> {
    const candidates = [
      this.publicUrlToRelativePath(publicUrl),
      this.publicUrlToRelativePath(thumbnailUrl),
    ].filter((c): c is NonNullable<typeof c> => Boolean(c));

    for (const candidate of candidates) {
      const targetUrl = `/api/v1/media/public/${candidate.relativePath}`;
      const [prodImgRef, catRef] = await Promise.all([
        queryRows<CountRow[]>(
          `SELECT COUNT(*) AS cnt FROM product_images WHERE image_path = ? OR thumbnail_path = ?`,
          [targetUrl, targetUrl],
        ),
        queryRows<CountRow[]>(
          `SELECT COUNT(*) AS cnt FROM categories WHERE image_path = ? AND deleted_at IS NULL`,
          [targetUrl],
        ),
      ]);

      const stillUsed =
        Number(prodImgRef[0]?.cnt ?? 0) > 0 || Number(catRef[0]?.cnt ?? 0) > 0;
      if (stillUsed) {
        continue;
      }

      const resolved = resolveSafeMediaFilePath(candidate.scope, candidate.fileName);
      await fs.rm(resolved.fullPath, { force: true }).catch(() => undefined);
      await executeStatement(
        `UPDATE media_assets
         SET is_orphaned = 1, deleted_at = UTC_TIMESTAMP()
         WHERE (relative_path = ? OR thumbnail_relative_path = ?) AND deleted_at IS NULL`,
        [candidate.relativePath, candidate.relativePath],
      );
    }
  }

  async listOrphanedMedia(): Promise<MediaAssetSummary[]> {
    const rows = await queryRows<MediaAssetRow[]>(
      `SELECT m.id, m.storage_scope, m.file_name, m.relative_path, m.thumbnail_relative_path,
              m.mime_type, m.file_size_bytes, m.width_px, m.height_px,
              m.entity_type, m.entity_id, m.is_orphaned, m.created_at
       FROM media_assets m
       WHERE m.deleted_at IS NULL
         AND NOT EXISTS (
           SELECT 1 FROM product_images pi
           WHERE pi.image_path = CONCAT('/api/v1/media/public/', m.relative_path)
              OR pi.thumbnail_path = CONCAT('/api/v1/media/public/', m.relative_path)
         )
         AND NOT EXISTS (
           SELECT 1 FROM categories c
           WHERE c.image_path = CONCAT('/api/v1/media/public/', m.relative_path)
             AND c.deleted_at IS NULL
         )
       ORDER BY m.created_at DESC
       LIMIT 200`,
    );

    return rows.map((row) => ({
      id: String(row.id),
      storageScope: row.storage_scope,
      fileName: row.file_name,
      relativePath: row.relative_path,
      publicUrl: `/api/v1/media/public/${row.relative_path}`,
      thumbnailRelativePath: row.thumbnail_relative_path,
      mimeType: row.mime_type,
      fileSizeBytes: Number(row.file_size_bytes),
      widthPx: Number(row.width_px),
      heightPx: Number(row.height_px),
      entityType: row.entity_type,
      entityId: row.entity_id ? String(row.entity_id) : null,
      isOrphaned: true,
      createdAt: new Date(row.created_at).toISOString(),
    }));
  }

  async cleanupOrphanedMedia(
    actor: AuthContextData,
    meta: { ipAddress: string; userAgent: string },
  ): Promise<{ deletedCount: number; freedBytes: number }> {
    const orphans = await this.listOrphanedMedia();
    if (orphans.length === 0) {
      return { deletedCount: 0, freedBytes: 0 };
    }

    let deletedCount = 0;
    let freedBytes = 0;

    await withTransaction(async (conn) => {
      for (const item of orphans) {
        const mainTarget = resolveSafeMediaFilePath(item.storageScope, item.fileName);
        await fs.rm(mainTarget.fullPath, { force: true }).catch(() => undefined);

        if (item.thumbnailRelativePath) {
          const thumbInfo = this.publicUrlToRelativePath(item.thumbnailRelativePath);
          if (thumbInfo) {
            const thumbTarget = resolveSafeMediaFilePath(thumbInfo.scope, thumbInfo.fileName);
            await fs.rm(thumbTarget.fullPath, { force: true }).catch(() => undefined);
          }
        }

        await executeWithConnection(
          conn,
          `UPDATE media_assets SET is_orphaned = 1, deleted_at = UTC_TIMESTAMP() WHERE id = ?`,
          [Number(item.id)],
        );

        deletedCount += 1;
        freedBytes += item.fileSizeBytes;
      }

      await executeWithConnection(
        conn,
        `INSERT INTO system_audit_logs (
          actor_user_id, module_key, action_type, entity_type, entity_id,
          summary, new_values_json, ip_address, user_agent
        ) VALUES (?, 'product_management', 'ORPHAN_MEDIA_CLEANED', 'media_assets', 'batch', ?, ?, ?, ?)`,
        [
          actor.user.id,
          `Cleaned ${deletedCount} orphaned media file(s)`,
          JSON.stringify(redactSensitiveData({ deletedCount, freedBytes })),
          meta.ipAddress,
          meta.userAgent.slice(0, 500),
        ],
      );
    });

    return { deletedCount, freedBytes };
  }
}

export const mediaService = new MediaService();
