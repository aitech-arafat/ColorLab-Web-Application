import { useState } from 'react';
import { Printer } from 'lucide-react';
import type { CategoryDivisionSlug } from '../config/categories';

export function CategoryVisual({
  slug,
  photo,
  alt,
  className = 'w-full aspect-[4/3]',
}: {
  slug: CategoryDivisionSlug | string;
  photo?: string;
  alt: string;
  className?: string;
}) {
  const [imgFailed, setImgFailed] = useState(false);

  if (photo && !imgFailed) {
    return (
      <div className={`relative overflow-hidden bg-slate-100 ${className}`}>
        <img
          src={photo}
          alt={alt}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover transition-transform duration-200 ease-out group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  return (
    <div
      data-fallback-slug={slug}
      className={`relative overflow-hidden bg-slate-100 flex flex-col items-center justify-center gap-2 p-4 text-center ${className}`}
    >
      <Printer className="w-7 h-7 text-[#142B4A]/45" aria-hidden="true" />
      <span className="text-xs font-medium text-slate-500 line-clamp-2">{alt}</span>
    </div>
  );
}
