import { Link } from 'react-router-dom';
import { ArrowRight, FileCheck2 } from 'lucide-react';
import { useLanguage } from '../../app/LanguageContext';
import { findCategoryDivision } from '../../config/categories';
import type { PublicProductSummary } from '../../types/catalog';
import { CategoryVisual } from '../CategoryVisual';

export function ProductCard({ product }: { product: PublicProductSummary }) {
  const { language, t } = useLanguage();
  const division = findCategoryDivision(product.categorySlug);
  const categoryName = language === 'bn' ? product.categoryNameBn : product.categoryNameEn;

  const modeLabel =
    product.pricingMode === 'manual_quote'
      ? t.featuredSection.manualQuoteBadge
      : product.pricingMode === 'hybrid'
        ? t.featuredSection.hybridBadge
        : t.featuredSection.calculatedBadge;

  return (
    <article className="group bg-white rounded-xl border border-slate-200 hover:border-[#F28C28] hover:-translate-y-0.5 transition-all duration-200 overflow-hidden flex flex-col justify-between shadow-2xs">
      <div>
        <Link to={`/products/${product.slug}`} className="block">
          {product.primaryImagePath ? (
            <div className="aspect-[4/3] w-full overflow-hidden bg-slate-100">
              <img
                src={product.primaryImagePath}
                alt={product.primaryImageAlt || product.name}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover transition-transform duration-200 ease-out group-hover:scale-[1.03]"
              />
            </div>
          ) : (
            <CategoryVisual
              slug={product.categorySlug}
              photo={division?.photo}
              alt={product.name}
              className="aspect-[4/3] w-full"
            />
          )}
        </Link>

        <div className="p-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
            <span className="truncate font-medium">{categoryName}</span>
            <span className="tabular-nums text-[11px] font-mono text-slate-400 shrink-0">
              {product.sku}
            </span>
          </div>

          <h3 className="font-bold text-base text-[#142B4A] leading-snug">
            <Link to={`/products/${product.slug}`} className="hover:text-[#D97714] transition-colors">
              {product.name}
            </Link>
          </h3>

          {product.shortDescription && (
            <p className="text-sm text-slate-600 line-clamp-2 leading-relaxed">
              {product.shortDescription}
            </p>
          )}
        </div>
      </div>

      <div className="px-5 pb-5 pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
        <div className="text-xs text-slate-600 space-y-0.5 min-w-0">
          <div className="font-bold text-[#142B4A] tabular-nums truncate">
            {product.startingPrice?.amount && product.startingPrice.amount > 0
              ? product.startingPrice.displayType === 'starting_from'
                ? `${language === 'bn' ? 'শুরু' : 'From'} ৳${product.startingPrice.amount.toLocaleString()}`
                : `৳${product.startingPrice.amount.toLocaleString()} / ${language === 'bn' ? 'পিস' : 'unit'}`
              : modeLabel}
          </div>
          <div className="inline-flex items-center gap-1 text-[11px] text-slate-500 truncate tabular-nums">
            <FileCheck2 className="w-3.5 h-3.5 text-[#F28C28] shrink-0" />
            <span className="truncate">
              {t.featuredSection.minQtyLabel}: {product.minimumQuantity}
            </span>
          </div>
        </div>

        <Link
          to={`/products/${product.slug}`}
          className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#142B4A] hover:bg-[#F28C28] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
        >
          <span>{t.featuredSection.configureCta}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </article>
  );
}
