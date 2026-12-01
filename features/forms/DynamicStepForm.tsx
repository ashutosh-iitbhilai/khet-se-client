'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Controller, useForm, type Resolver } from 'react-hook-form';
import { Check, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { FormField } from '@/components/ui/form-field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { DocumentInput } from '@/features/documents/DocumentInput';
import { applyServerErrors } from '@/features/auth/applyServerErrors';
import { cleanAnswers, isVisible, validateStep, type Answers } from '@/lib/forms';
import { cn } from '@/lib/utils';
import type { DocumentKind, FieldDef, StepDef } from '@/services/onboarding.service';

const dateValue = (v: unknown) => (typeof v === 'string' ? v.slice(0, 10) : '');

interface Props {
  step: StepDef;
  initial: Answers;
  disabled?: boolean;
  /** Which private-document kind each document field uploads as. */
  documentKinds?: Record<string, DocumentKind>;
  /** Auto-save (draft). Should not throw for validation; the API accepts partial answers. */
  onDraft: (values: Answers) => Promise<void>;
  /** Save and mark complete. Throws ApiError with field details on validation failure. */
  onComplete: (values: Answers) => Promise<void>;
  submitLabel?: string;
}

/**
 * Renders one step of a server-defined form: conditional questions, field validation,
 * auto-save of drafts (debounced), and "save and continue".
 */
export function DynamicStepForm({ step, initial, disabled, documentKinds = {}, onDraft, onComplete, submitLabel = 'Save and continue' }: Props) {
  const resolver: Resolver<Answers> = useMemo(
    () => async (values) => {
      const errors = validateStep(step, values, 'complete');
      return Object.keys(errors).length
        ? { values: {}, errors: Object.fromEntries(Object.entries(errors).map(([k, message]) => [k, { type: 'validate', message }])) }
        : { values, errors: {} };
    },
    [step],
  );
  // An untouched yes/no question means "no", so nobody has to switch a toggle on and off to answer it.
  const defaults = useMemo(() => ({ ...Object.fromEntries(step.fields.filter((f) => f.type === 'boolean').map((f) => [f.name, false])), ...initial }), [step, initial]);
  const form = useForm<Answers>({ defaultValues: defaults, resolver, mode: 'onTouched' });
  const values = form.watch();
  const [saved, setSaved] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [formError, setFormError] = useState<string | null>(null);
  const lastSaved = useRef(JSON.stringify(cleanAnswers(step, initial)));

  // Auto-save: a second after the last change, store whatever is valid so far.
  useEffect(() => {
    if (disabled) return;
    const answers = cleanAnswers(step, values);
    const json = JSON.stringify(answers);
    if (json === lastSaved.current) return;
    const badDraft = validateStep(step, values, 'draft');
    if (Object.keys(badDraft).length) return; // wait until what's typed is valid
    const t = setTimeout(async () => {
      setSaved('saving');
      try {
        await onDraft(answers);
        lastSaved.current = json;
        setSaved('saved');
      } catch {
        setSaved('error');
      }
    }, 1000);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(values), disabled]);

  const submit = form.handleSubmit(async (v) => {
    setFormError(null);
    try {
      const answers = cleanAnswers(step, v);
      await onComplete(answers);
      lastSaved.current = JSON.stringify(answers);
    } catch (err) {
      setFormError(applyServerErrors(err, form.setError, step.fields.map((f) => f.name)));
    }
  });

  const renderField = (f: FieldDef) => {
    const id = `${step.id}-${f.name}`;
    const err = form.formState.errors[f.name]?.message as string | undefined;
    const label = f.required ? f.label : `${f.label} (optional)`;
    return (
      <Controller
        key={f.name}
        name={f.name}
        control={form.control}
        render={({ field }) => {
          if (f.type === 'boolean') {
            return (
              <div>
                <Switch id={id} checked={!!field.value} onChange={(c) => field.onChange(c)} label={f.label} description={f.hint} />
                {err && <p className="mt-1 text-xs text-danger">{err}</p>}
              </div>
            );
          }
          let control: React.ReactNode;
          switch (f.type) {
            case 'textarea':
              control = <Textarea id={id} rows={4} value={(field.value as string) ?? ''} onChange={field.onChange} onBlur={field.onBlur} invalid={!!err} disabled={disabled} />;
              break;
            case 'number':
              control = <Input id={id} type="number" inputMode="numeric" value={(field.value as number | string) ?? ''} onChange={(e) => field.onChange(e.target.value === '' ? '' : Number(e.target.value))} onBlur={field.onBlur} invalid={!!err} disabled={disabled} />;
              break;
            case 'date':
              control = <Input id={id} type="date" value={dateValue(field.value)} onChange={field.onChange} onBlur={field.onBlur} invalid={!!err} disabled={disabled} />;
              break;
            case 'select':
              control = (
                <Select id={id} value={(field.value as string) ?? ''} onChange={field.onChange} onBlur={field.onBlur} invalid={!!err} disabled={disabled}>
                  <option value="">Choose…</option>
                  {f.options?.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              );
              break;
            case 'multiselect': {
              const selected = (field.value as string[] | undefined) ?? [];
              control = (
                <div className="flex flex-wrap gap-2" role="group" aria-labelledby={id}>
                  {f.options?.map((o) => {
                    const on = selected.includes(o.value);
                    return (
                      <button
                        key={o.value}
                        type="button"
                        aria-pressed={on}
                        disabled={disabled}
                        onClick={() => field.onChange(on ? selected.filter((x) => x !== o.value) : [...selected, o.value])}
                        className={cn('border px-3 py-1.5 text-sm', on ? 'border-leaf bg-sprout text-leaf-dark' : 'border-line bg-white hover:border-leaf/50')}
                      >
                        {on && <Check className="mr-1 inline h-3.5 w-3.5" aria-hidden />}
                        {o.label}
                      </button>
                    );
                  })}
                </div>
              );
              break;
            }
            case 'document':
              control = <DocumentInput id={id} kind={documentKinds[f.name] ?? 'other'} value={(field.value as string) ?? ''} onChange={(v) => field.onChange(v)} invalid={!!err} />;
              break;
            default:
              control = <Input id={id} value={(field.value as string) ?? ''} onChange={field.onChange} onBlur={field.onBlur} invalid={!!err} disabled={disabled} />;
          }
          return (
            <FormField id={id} label={label} error={err} hint={f.hint}>
              {control}
            </FormField>
          );
        }}
      />
    );
  };

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      {step.fields.filter((f) => isVisible(f, values)).map(renderField)}
      {formError && <Alert>{formError}</Alert>}
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" loading={form.formState.isSubmitting} disabled={disabled}>
          {submitLabel}
        </Button>
        <span className="text-xs text-soil-muted" aria-live="polite">
          {saved === 'saving' && (
            <>
              <Loader2 className="mr-1 inline h-3 w-3 animate-spin" /> Saving draft…
            </>
          )}
          {saved === 'saved' && 'Draft saved'}
          {saved === 'error' && 'Could not save the draft. Your answers are still here.'}
        </span>
      </div>
    </form>
  );
}
