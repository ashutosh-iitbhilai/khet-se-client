/**
 * Client mirror of the API's form engine (server/src/core/forms): validates a step defined by a
 * server-provided form definition, so people get instant field messages. The API validates
 * again on save; its answer is authoritative.
 */
import type { FieldDef, StepDef } from '@/services/onboarding.service';

export type Answers = Record<string, unknown>;

export const isVisible = (f: FieldDef, a: Answers) => !f.showIf || a[f.showIf.field] === f.showIf.equals;
const isEmpty = (v: unknown) => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);

function fieldError(f: FieldDef, v: unknown): string | null {
  switch (f.type) {
    case 'text':
    case 'textarea': {
      const s = String(v).trim();
      if (f.min && s.length < f.min) return `At least ${f.min} characters`;
      const max = f.max ?? (f.type === 'text' ? 200 : 2000);
      if (s.length > max) return `At most ${max} characters`;
      if (f.pattern && !new RegExp(f.pattern).test(s)) return f.patternMessage ?? 'Invalid format';
      return null;
    }
    case 'number': {
      const n = Number(v);
      if (!Number.isFinite(n)) return 'Enter a number';
      if (f.min !== undefined && n < f.min) return `At least ${f.min}`;
      if (f.max !== undefined && n > f.max) return `At most ${f.max}`;
      return null;
    }
    case 'date': {
      const d = new Date(String(v));
      if (Number.isNaN(d.getTime())) return 'Enter a valid date';
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (f.future && d <= today) return 'Must be a future date';
      if (f.past && d > new Date()) return 'Cannot be in the future';
      return null;
    }
    case 'select':
      return (f.options ?? []).some((o) => o.value === v) ? null : 'Choose one of the options';
    case 'multiselect':
      if (f.min && (v as unknown[]).length < f.min) return `Choose at least ${f.min}`;
      return null;
    case 'document':
      return /^[a-f0-9]{24}$/.test(String(v)) || /^https:\/\/\S+$/.test(String(v)) ? null : 'Upload a file or give an https link';
    default:
      return null;
  }
}

/** Field errors for one step; `complete` also checks required fields. */
export function validateStep(step: StepDef, a: Answers, mode: 'draft' | 'complete') {
  const errors: Record<string, string> = {};
  for (const f of step.fields) {
    if (!isVisible(f, a)) continue;
    const v = a[f.name];
    if (isEmpty(v)) {
      if (mode === 'complete' && f.required) errors[f.name] = `${f.label} is required`;
      continue;
    }
    const e = fieldError(f, v);
    if (e) errors[f.name] = e;
  }
  return errors;
}

/** Only visible, non-empty answers — what gets saved. */
export function cleanAnswers(step: StepDef, a: Answers): Answers {
  const out: Answers = {};
  for (const f of step.fields) {
    if (!isVisible(f, a) || isEmpty(a[f.name])) continue;
    out[f.name] = f.type === 'number' ? Number(a[f.name]) : a[f.name];
  }
  return out;
}
