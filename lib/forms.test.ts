import { describe, expect, it } from 'vitest';
import { cleanAnswers, validateStep } from './forms';
import type { StepDef } from '@/services/onboarding.service';

const step: StepDef = {
  id: 'certification',
  title: 'Organic certification',
  fields: [
    { name: 'claimsOrganic', type: 'boolean', label: 'I have a certificate', required: true },
    { name: 'certificateNumber', type: 'text', label: 'Certificate number', required: true, min: 3, showIf: { field: 'claimsOrganic', equals: true } },
    { name: 'validUntil', type: 'date', label: 'Valid until', required: true, future: true, showIf: { field: 'claimsOrganic', equals: true } },
    { name: 'pincode', type: 'text', label: 'PIN', pattern: '^\\d{6}$', patternMessage: 'Enter a 6-digit PIN code' },
    { name: 'years', type: 'number', label: 'Years', min: 0, max: 80 },
  ],
};

describe('client form engine (mirror of the API rules)', () => {
  it('asks for conditional questions only when they apply', () => {
    expect(validateStep(step, { claimsOrganic: false }, 'complete')).toEqual({});
    expect(Object.keys(validateStep(step, { claimsOrganic: true }, 'complete'))).toEqual(['certificateNumber', 'validUntil']);
  });

  it('checks values in drafts without requiring missing ones', () => {
    expect(validateStep(step, { pincode: '12' }, 'draft')).toEqual({ pincode: 'Enter a 6-digit PIN code' });
    expect(validateStep(step, { years: 120 }, 'draft')).toEqual({ years: 'At most 80' });
    expect(validateStep(step, { claimsOrganic: true, validUntil: '2000-01-01' }, 'draft')).toEqual({ validUntil: 'Must be a future date' });
    expect(validateStep(step, {}, 'draft')).toEqual({});
  });

  it('saves only visible, non-empty answers', () => {
    expect(cleanAnswers(step, { claimsOrganic: false, certificateNumber: 'OLD-1', pincode: '', years: '12' })).toEqual({ claimsOrganic: false, years: 12 });
  });
});
