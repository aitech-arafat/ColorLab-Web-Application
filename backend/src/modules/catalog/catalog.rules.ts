import crypto from 'node:crypto';
import type {
  AdminProductDetail,
  OptionInputType,
  ProductOptionDetail,
  ProductOptionRuleDetail,
  ProductQuantityPresetDetail,
  PublishReadinessResult,
} from './catalog.types.js';

export type OptionSelectionValue = string | number | boolean | string[] | null | undefined;
export type OptionSelectionsMap = Record<string, OptionSelectionValue>;

export interface EvaluatedOptionState {
  optionCode: string;
  visible: boolean;
  required: boolean;
  allowedValueCodes: string[] | null;
  excludedValueCodes: string[];
}

export interface ConfigurationValidationError {
  field: string;
  code: string;
  messageEn: string;
  messageBn: string;
}

export interface ConfigurationValidationResult {
  valid: boolean;
  quantity: number;
  errors: ConfigurationValidationError[];
  optionStates: Record<string, EvaluatedOptionState>;
  normalizedSpecSummary: {
    optionCode: string;
    optionNameEn: string;
    optionNameBn: string;
    valueDisplayEn: string;
    valueDisplayBn: string;
    rawValue: string | string[] | number | boolean;
  }[];
  pricingStatus: 'pending_phase_06';
}

const CHOICE_INPUT_TYPES = new Set<OptionInputType>(['select', 'radio', 'checkbox', 'color']);

export function computeVariantCombinationHash(attributes: Record<string, string>): string {
  const entries = Object.entries(attributes)
    .map(([k, v]) => [k.trim().toLowerCase(), String(v).trim().toLowerCase()] as const)
    .sort(([a], [b]) => a.localeCompare(b));
  const canonical = JSON.stringify(entries);
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

function toStringArray(val: OptionSelectionValue): string[] {
  if (val === null || val === undefined) return [];
  if (Array.isArray(val)) return val.map((item) => String(item).trim()).filter(Boolean);
  const str = String(val).trim();
  return str ? [str] : [];
}

function ruleMatches(rule: ProductOptionRuleDetail, selections: OptionSelectionsMap): boolean {
  const selectedList = toStringArray(selections[rule.sourceOptionCode]);
  const triggers = rule.triggerValues.map((v) => String(v).trim());

  if (rule.operator === 'equals') {
    return triggers.length > 0 && selectedList.includes(triggers[0]);
  }
  if (rule.operator === 'not_equals') {
    return triggers.length > 0 && !selectedList.includes(triggers[0]);
  }
  if (rule.operator === 'in') {
    return selectedList.some((item) => triggers.includes(item));
  }
  return false;
}

export function evaluateProductOptionStates(
  options: ProductOptionDetail[],
  rules: ProductOptionRuleDetail[],
  selections: OptionSelectionsMap,
): Record<string, EvaluatedOptionState> {
  const states: Record<string, EvaluatedOptionState> = {};

  for (const opt of options) {
    states[opt.optionCode] = {
      optionCode: opt.optionCode,
      visible: opt.isActive && opt.isCustomerVisible && !opt.isInternalOnly,
      required: opt.isRequired,
      allowedValueCodes: null,
      excludedValueCodes: [],
    };
  }

  // If an option is controlled by explicit 'show' rules, default to hidden until a matching rule shows it.
  const hasShowRuleForTarget = new Set<string>(
    rules.filter((r) => r.isActive && r.ruleAction === 'show').map((r) => r.targetOptionCode),
  );
  for (const code of hasShowRuleForTarget) {
    if (states[code]) {
      states[code].visible = false;
    }
  }

  const orderedRules = [...rules].filter((r) => r.isActive).sort((a, b) => a.sortOrder - b.sortOrder);

  for (const rule of orderedRules) {
    const target = states[rule.targetOptionCode];
    if (!target) continue;
    if (!ruleMatches(rule, selections)) continue;

    if (rule.ruleAction === 'show') {
      target.visible = true;
    } else if (rule.ruleAction === 'hide') {
      target.visible = false;
      target.required = false;
    } else if (rule.ruleAction === 'require') {
      target.required = true;
    } else if (rule.ruleAction === 'restrict_values') {
      const allowed = (rule.allowedValues ?? []).map((v) => String(v).trim()).filter(Boolean);
      if (target.allowedValueCodes === null) {
        target.allowedValueCodes = allowed;
      } else {
        target.allowedValueCodes = target.allowedValueCodes.filter((c) => allowed.includes(c));
      }
    } else if (rule.ruleAction === 'exclude_values') {
      const excluded = (rule.allowedValues ?? []).map((v) => String(v).trim()).filter(Boolean);
      target.excludedValueCodes = Array.from(new Set([...target.excludedValueCodes, ...excluded]));
    }
  }

  return states;
}

export function validateProductConfiguration(
  product: {
    minimumQuantity: number;
    maximumQuantity: number | null;
    quantityIncrement: number;
    allowCustomQuantity: boolean;
    quantityPresets: ProductQuantityPresetDetail[];
    options: ProductOptionDetail[];
    optionRules: ProductOptionRuleDetail[];
  },
  input: {
    quantity: number;
    selections: OptionSelectionsMap;
  },
): ConfigurationValidationResult {
  const errors: ConfigurationValidationError[] = [];
  const qty = Number(input.quantity);
  const activePresets = product.quantityPresets.filter((p) => p.isActive);

  if (!Number.isInteger(qty) || qty < product.minimumQuantity) {
    errors.push({
      field: 'quantity',
      code: 'MIN_QUANTITY_NOT_MET',
      messageEn: `Minimum order quantity is ${product.minimumQuantity}.`,
      messageBn: `সর্বনিম্ন অর্ডার পরিমাণ ${product.minimumQuantity}।`,
    });
  } else if (product.maximumQuantity !== null && qty > product.maximumQuantity) {
    errors.push({
      field: 'quantity',
      code: 'MAX_QUANTITY_EXCEEDED',
      messageEn: `Maximum order quantity is ${product.maximumQuantity}.`,
      messageBn: `সর্বোচ্চ অর্ডার পরিমাণ ${product.maximumQuantity}।`,
    });
  } else if (!product.allowCustomQuantity && activePresets.length > 0) {
    const matchesPreset = activePresets.some((p) => p.quantityValue === qty);
    if (!matchesPreset) {
      errors.push({
        field: 'quantity',
        code: 'PRESET_QUANTITY_REQUIRED',
        messageEn: 'Please choose one of the predefined package quantities.',
        messageBn: 'অনুগ্রহ করে নির্ধারিত প্যাকেজ পরিমাণের একটি নির্বাচন করুন।',
      });
    }
  } else if (product.quantityIncrement > 1) {
    const offset = qty - product.minimumQuantity;
    if (offset % product.quantityIncrement !== 0) {
      errors.push({
        field: 'quantity',
        code: 'INVALID_QUANTITY_INCREMENT',
        messageEn: `Quantity must increase in steps of ${product.quantityIncrement} starting from ${product.minimumQuantity}.`,
        messageBn: `পরিমাণ ${product.minimumQuantity} থেকে শুরু করে ${product.quantityIncrement}-এর গুণিতকে হতে হবে।`,
      });
    }
  }

  const optionStates = evaluateProductOptionStates(
    product.options,
    product.optionRules,
    input.selections,
  );
  const normalizedSpecSummary: ConfigurationValidationResult['normalizedSpecSummary'] = [];

  for (const opt of product.options) {
    const state = optionStates[opt.optionCode];
    if (!state || !state.visible) continue;

    const rawVal = input.selections[opt.optionCode];
    const selectedTokens = toStringArray(rawVal);

    if (state.required && selectedTokens.length === 0) {
      errors.push({
        field: opt.optionCode,
        code: 'REQUIRED_OPTION_MISSING',
        messageEn: `${opt.nameEn} is required.`,
        messageBn: `${opt.nameBn} নির্বাচন করা আবশ্যক।`,
      });
      continue;
    }

    if (selectedTokens.length === 0) {
      continue;
    }

    if (CHOICE_INPUT_TYPES.has(opt.inputType)) {
      const activeValues = opt.values.filter((v) => v.isActive);
      const validCodes = new Set(activeValues.map((v) => v.valueCode));

      if (opt.inputType !== 'checkbox' && selectedTokens.length > 1) {
        errors.push({
          field: opt.optionCode,
          code: 'MULTIPLE_VALUES_NOT_ALLOWED',
          messageEn: `Only one option may be selected for ${opt.nameEn}.`,
          messageBn: `${opt.nameBn}-এর জন্য শুধুমাত্র একটি বিকল্প নির্বাচন করা যাবে।`,
        });
        continue;
      }

      const valueLabelsEn: string[] = [];
      const valueLabelsBn: string[] = [];

      for (const token of selectedTokens) {
        if (!validCodes.has(token)) {
          errors.push({
            field: opt.optionCode,
            code: 'INVALID_OPTION_VALUE',
            messageEn: `Selected value "${token}" is not valid for ${opt.nameEn}.`,
            messageBn: `${opt.nameBn}-এর জন্য "${token}" সঠিক বিকল্প নয়।`,
          });
          continue;
        }
        if (state.allowedValueCodes !== null && !state.allowedValueCodes.includes(token)) {
          errors.push({
            field: opt.optionCode,
            code: 'OPTION_VALUE_RESTRICTED_BY_RULE',
            messageEn: `Selected value "${token}" is not compatible with your current configuration for ${opt.nameEn}.`,
            messageBn: `বর্তমান কনফিগারেশনের সাথে ${opt.nameBn}-এর "${token}" সামঞ্জস্যপূর্ণ নয়।`,
          });
          continue;
        }
        if (state.excludedValueCodes.includes(token)) {
          errors.push({
            field: opt.optionCode,
            code: 'OPTION_VALUE_EXCLUDED_BY_RULE',
            messageEn: `Selected value "${token}" cannot be combined with your selected options for ${opt.nameEn}.`,
            messageBn: `নির্বাচিত অপশনের সাথে ${opt.nameBn}-এর "${token}" একসাথে ব্যবহার করা যাবে না।`,
          });
          continue;
        }

        const foundVal = activeValues.find((v) => v.valueCode === token)!;
        valueLabelsEn.push(foundVal.labelEn);
        valueLabelsBn.push(foundVal.labelBn);
      }

      if (valueLabelsEn.length > 0) {
        normalizedSpecSummary.push({
          optionCode: opt.optionCode,
          optionNameEn: opt.nameEn,
          optionNameBn: opt.nameBn,
          valueDisplayEn: valueLabelsEn.join(', '),
          valueDisplayBn: valueLabelsBn.join(', '),
          rawValue: opt.inputType === 'checkbox' ? selectedTokens : selectedTokens[0],
        });
      }
    } else if (opt.inputType === 'number' || opt.inputType === 'quantity') {
      const num = Number(selectedTokens[0]);
      if (!Number.isFinite(num)) {
        errors.push({
          field: opt.optionCode,
          code: 'INVALID_NUMERIC_OPTION',
          messageEn: `${opt.nameEn} must be a valid number.`,
          messageBn: `${opt.nameBn} অবশ্যই একটি সঠিক সংখ্যা হতে হবে।`,
        });
        continue;
      }
      if (opt.minValue !== null && num < opt.minValue) {
        errors.push({
          field: opt.optionCode,
          code: 'OPTION_BELOW_MIN',
          messageEn: `${opt.nameEn} must be at least ${opt.minValue}.`,
          messageBn: `${opt.nameBn} কমপক্ষে ${opt.minValue} হতে হবে।`,
        });
        continue;
      }
      if (opt.maxValue !== null && num > opt.maxValue) {
        errors.push({
          field: opt.optionCode,
          code: 'OPTION_ABOVE_MAX',
          messageEn: `${opt.nameEn} cannot exceed ${opt.maxValue}.`,
          messageBn: `${opt.nameBn} সর্বোচ্চ ${opt.maxValue}-এর বেশি হতে পারবে না।`,
        });
        continue;
      }
      normalizedSpecSummary.push({
        optionCode: opt.optionCode,
        optionNameEn: opt.nameEn,
        optionNameBn: opt.nameBn,
        valueDisplayEn: String(num),
        valueDisplayBn: String(num),
        rawValue: num,
      });
    } else {
      const textVal = selectedTokens[0].slice(0, 240);
      normalizedSpecSummary.push({
        optionCode: opt.optionCode,
        optionNameEn: opt.nameEn,
        optionNameBn: opt.nameBn,
        valueDisplayEn: textVal,
        valueDisplayBn: textVal,
        rawValue: textVal,
      });
    }
  }

  return {
    valid: errors.length === 0,
    quantity: qty,
    errors,
    optionStates,
    normalizedSpecSummary,
    pricingStatus: 'pending_phase_06',
  };
}

export function evaluatePublishReadiness(detail: AdminProductDetail): PublishReadinessResult {
  const issues: string[] = [];

  if (detail.deletedAt) {
    issues.push('Archived products must be restored before publishing.');
  }
  if (!detail.nameEn || detail.nameEn.trim().length < 2) {
    issues.push('English product name is required.');
  }
  if (!detail.nameBn || detail.nameBn.trim().length < 2) {
    issues.push('Bengali product name is required.');
  }
  if (!detail.categoryId || !detail.categoryIsActive) {
    issues.push('Product must belong to an active parent category.');
  }
  if (!detail.sku || detail.sku.trim().length < 2) {
    issues.push('Product SKU is required.');
  }
  if (!detail.slug || detail.slug.trim().length < 2) {
    issues.push('Product slug is required.');
  }
  if (detail.minimumQuantity < 1) {
    issues.push('Minimum order quantity must be at least 1.');
  }
  if (detail.quantityIncrement < 1) {
    issues.push('Quantity increment must be at least 1.');
  }
  if (detail.maximumQuantity !== null && detail.maximumQuantity < detail.minimumQuantity) {
    issues.push('Maximum quantity cannot be lower than minimum quantity.');
  }
  if (!detail.supportsSingleSide && !detail.supportsDoubleSide) {
    issues.push('Enable at least one printing side option (single-sided or double-sided).');
  }

  for (const opt of detail.options) {
    if (opt.isActive && CHOICE_INPUT_TYPES.has(opt.inputType)) {
      const activeValCount = opt.values.filter((v) => v.isActive).length;
      if (activeValCount === 0) {
        issues.push(`Option "${opt.nameEn}" requires at least one active option value.`);
      }
    }
  }

  return {
    ready: issues.length === 0,
    issues,
  };
}
