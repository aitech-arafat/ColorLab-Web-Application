export type MediaScope = 'products' | 'categories' | 'thumbnails';

export type AllowedImageMime = 'image/jpeg' | 'image/png' | 'image/webp';
export type AllowedImageExt = 'jpg' | 'png' | 'webp';

export interface ValidatedImageInfo {
  mimeType: AllowedImageMime;
  ext: AllowedImageExt;
  width: number;
  height: number;
  sizeBytes: number;
  sha256Hash: string;
}

export interface StoredMediaAsset {
  assetId: number;
  scope: MediaScope;
  fileName: string;
  relativePath: string;
  publicUrl: string;
  thumbnailRelativePath: string | null;
  thumbnailPublicUrl: string | null;
  mimeType: AllowedImageMime;
  fileSizeBytes: number;
  widthPx: number;
  heightPx: number;
  sha256Hash: string;
}

export interface MediaAssetSummary {
  id: string;
  storageScope: MediaScope;
  fileName: string;
  relativePath: string;
  publicUrl: string;
  thumbnailRelativePath: string | null;
  mimeType: string;
  fileSizeBytes: number;
  widthPx: number;
  heightPx: number;
  entityType: string | null;
  entityId: string | null;
  isOrphaned: boolean;
  createdAt: string;
}
