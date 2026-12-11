export interface AdminCategoryRecord {
  id: number;
  parentId: number | null;
  parentSlug: string | null;
  parentNameEn: string | null;
  parentNameBn: string | null;
  slug: string;
  nameEn: string;
  nameBn: string;
  descriptionEn: string | null;
  descriptionBn: string | null;
  imagePath: string | null;
  iconName: string | null;
  sortOrder: number;
  isFeatured: boolean;
  showInNav: boolean;
  showInHome: boolean;
  isActive: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
  productCount: number;
  activeProductCount: number;
  childCount: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface AdminCategoryTreeNode extends AdminCategoryRecord {
  children: AdminCategoryTreeNode[];
}

export interface CreateCategoryInput {
  parentId: number | null;
  slug: string;
  nameEn: string;
  nameBn: string;
  descriptionEn: string | null;
  descriptionBn: string | null;
  iconName: string | null;
  sortOrder: number;
  isFeatured: boolean;
  showInNav: boolean;
  showInHome: boolean;
  isActive: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
}

export type UpdateCategoryInput = Partial<CreateCategoryInput>;
