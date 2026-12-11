# ColorLab Printers — 18-Point Commercial Prepress Checklist

Automated header inspection (`artwork.validation.ts`) deliberately separates **machine-measurable metadata** from checks requiring **manual prepress operator inspection**:

## Automated Inspection Results
- Magic-byte file integrity & MIME confirmation (`file_integrity`)
- Raster pixel dimensions & embedded JFIF/PNG `pHYs` DPI vs ordered trim × required DPI (`image_resolution`)
- Heuristic PDF `/Pages /Count` page count check (`page_count`)
- Unverified checks are honestly flagged `outcome: 'unverified'` (`verificationMode: 'manual'`).

## 18 Prepress Checklist Keys (`artwork_prepress_reviews`)
`file_integrity`*, `finished_dimensions`*, `document_dimensions`*, `bleed`*, `safe_area`*, `image_resolution`*, `color_mode`*, `page_count`, `printing_sides`*, `font_embedding`*, `missing_fonts`*, `linked_images`, `transparency`, `overprint`, `spot_colors`, `dieline`, `orientation`*, `finishing_compatibility`* (`*` = mandatory).

- Submitting `passed` or `passed_with_warnings` is blocked unless all mandatory items are verified/passed and `bleedVerified`, `safeAreaVerified`, and `fontsVerified` are not `failed`.
- Submitting `correction_required` or `failed` requires documented `rejectionReasons` and transitions the request to `design_revision`.
