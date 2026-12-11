import type { ProductOptionGroup, PublicOptionRule } from '../types/catalog';

export type ClientOptionSelections = Record<string, string | string[] | number | boolean>;

export interface ClientEvaluatedOptionState {
  visible: boolean;
  required: boolean;
  allowedValueCodes: string[] | null;
  excludedValueCodes: string[];
}

function toTokens(val: string | string[] | number | boolean | undefined): string[] {
  if (val === undefined || val === null) return [];
  if (Array.isArray(val)) return val.map((v) => String(v).trim()).filter(Boolean);
  const str = String(val).trim();
  return str ? [str] : [];
}

function matchesRule(rule: PublicOptionRule, selections: ClientOptionSelections): boolean {
  const selected = toTokens(selections[rule.sourceOptionCode]);
  const triggers = rule.triggerValues.map((v) => String(v).trim());
  if (rule.operator === 'equals') {
    return triggers.length > 0 && selected.includes(triggers[0]);
  }
  if (rule.operator === 'not_equals') {
    return triggers.length > 0 && !selected.includes(triggers[0]);
  }
  if (rule.operator === 'in') {
    return selected.some((v) => triggers.includes(v));
  }
  return false;
}

export function evaluateClientOptionStates(
  options: ProductOptionGroup[],
  rules: PublicOptionRule[],
  selections: ClientOptionSelections,
): Record<string, ClientEvaluatedOptionState> {
  const states: Record<string, ClientEvaluatedOptionState> = {};

  for (const opt of options) {
    states[opt.code] = {
      visible: true,
      required: opt.isRequired,
      allowedValueCodes: null,
      excludedValueCodes: [],
    };
  }

  const showControlled = new Set(
    rules.filter((r) => r.isActive && r.ruleAction === 'show').map((r) => r.targetOptionCode),
  );
  for (const code of showControlled) {
    if (states[code]) {
      states[code].visible = false;
    }
  }

  for (const rule of [...rules].filter((r) => r.isActive).sort((a, b) => a.sortOrder - b.sortOrder)) {
    const target = states[rule.targetOptionCode];
    if (!target || !matchesRule(rule, selections)) continue;

    if (rule.ruleAction === 'show') {
      target.visible = true;
    } else if (rule.ruleAction === 'hide') {
      target.visible = false;
      target.required = false;
    } else if (rule.ruleAction === 'require') {
      target.required = true;
    } else if (rule.ruleAction === 'restrict_values') {
      const allowed = (rule.allowedValues ?? []).map((v) => v.trim()).filter(Boolean);
      target.allowedValueCodes =
        target.allowedValueCodes === null
          ? allowed
          : target.allowedValueCodes.filter((c) => allowed.includes(c));
    } else if (rule.ruleAction === 'exclude_values') {
      const excluded = (rule.allowedValues ?? []).map((v) => v.trim()).filter(Boolean);
      target.excludedValueCodes = Array.from(new Set([...target.excludedValueCodes, ...excluded]));
    }
  }

  return states;
}
