'use client';

import { useEffect, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { FormField } from '@/components/ui/form-field';
import { Alert } from '@/components/ui/alert';
import { Switch } from '@/components/ui/switch';
import { SafeImage } from '@/components/ui/safe-image';
import { applyServerErrors } from '@/features/auth/applyServerErrors';
import { inventoryService, type ListingPayload } from '@/services/farmer.service';
import { listingService } from '@/services/listing.service';
import { ImageListInput } from '@/features/farmer/ImageListInput';
import type { DeviceFix } from '@/services/upload.service';
import { todayInput, toDateInput, UNIT_LABELS } from '@/lib/labels';
import { formatINR } from '@/lib/utils';
import { UNITS, type Farm, type InventoryItem, type Product, type ProductType } from '@/types';

const num = (msg: string) => z.coerce.number({ invalid_type_error: msg });

const baseSchema = z.object({
  farm: z.string(),
  price: num('Enter a price').min(1, 'Price must be at least ₹1').max(100000),
  unit: z.enum(UNITS),
  packSizeGrams: z.union([z.literal(''), z.coerce.number().int().min(1).max(50000)]),
  quantityAvailable: num('Enter how much you have').min(0, 'Cannot be negative').max(100000),
  minOrderQty: num('Enter a minimum').min(0.1, 'At least 0.1').max(1000),
  harvestDate: z.string(),
  processedDate: z.string(),
  expiryDate: z.string(),
  packaging: z.string().trim().max(120),
  description: z.string().trim().max(600),
  images: z.array(z.string()).max(6),
  organicClaim: z.boolean(),
  isActive: z.boolean(),
});
type Values = z.infer<typeof baseSchema>;

/** Same fresh/dry rules as the API, so farmers get instant feedback. */
function schemaFor(type: ProductType, needsFarm: boolean, editing: boolean) {
  return baseSchema.superRefine((v, ctx) => {
    const today = todayInput();
    if (needsFarm && !v.farm) ctx.addIssue({ code: 'custom', path: ['farm'], message: 'Choose a farm' });
    if (editing) {
      // Harvest dates belong to batches once the listing exists.
    } else if (type === 'fresh') {
      if (!v.harvestDate) ctx.addIssue({ code: 'custom', path: ['harvestDate'], message: 'When was it harvested?' });
      else if (v.harvestDate > today) ctx.addIssue({ code: 'custom', path: ['harvestDate'], message: 'Cannot be in the future' });
    } else {
      if (!v.processedDate) ctx.addIssue({ code: 'custom', path: ['processedDate'], message: 'When was it dried / packed?' });
      else if (v.processedDate > today) ctx.addIssue({ code: 'custom', path: ['processedDate'], message: 'Cannot be in the future' });
      if (!v.expiryDate) ctx.addIssue({ code: 'custom', path: ['expiryDate'], message: 'Enter a best-before date' });
      else if (v.expiryDate <= today) ctx.addIssue({ code: 'custom', path: ['expiryDate'], message: 'Must be in the future' });
      else if (v.processedDate && v.expiryDate <= v.processedDate)
        ctx.addIssue({ code: 'custom', path: ['expiryDate'], message: 'Must be after the processing date' });
    }
    if (v.unit === 'packet' && v.packSizeGrams === '')
      ctx.addIssue({ code: 'custom', path: ['packSizeGrams'], message: 'Enter the packet weight' });
    // Customers see the farmer's own photos, so every product needs at least one.
    if (v.images.length === 0) ctx.addIssue({ code: 'custom', path: ['images'], message: 'Add at least one photo of your produce' });
  });
}

interface ListingFormProps {
  product: Pick<Product, 'id' | 'name' | 'localName' | 'image' | 'type' | 'defaultUnit'>;
  farms: Farm[];
  /** When editing an existing listing. */
  item?: InventoryItem;
  onSaved: (item: InventoryItem) => void;
  /** Called with the new listing id after "Save as draft". */
  onDraftSaved?: (id: string) => void;
  onCancel?: () => void;
  /** The farmer has a verified organic certificate. */
  organicAllowed?: boolean;
}

export function ListingForm({ product, farms, item, onSaved, onDraftSaved, onCancel, organicAllowed = false }: ListingFormProps) {
  const [formError, setFormError] = useState<string | null>(null);
  const isFresh = product.type === 'fresh';
  const needsFarm = !item && farms.length > 1;

  const {
    register,
    control,
    handleSubmit,
    watch,
    setError,
    formState: { errors, isSubmitting, isDirty, dirtyFields, defaultValues: loaded },
    reset,
  } = useForm<Values>({
    resolver: zodResolver(schemaFor(product.type, needsFarm, !!item)),
    defaultValues: {
      farm: item ? '' : farms.length === 1 ? farms[0].id : '',
      price: item?.price ?? ('' as unknown as number),
      unit: item?.unit ?? product.defaultUnit,
      packSizeGrams: item?.packSizeGrams ?? '',
      quantityAvailable: item?.quantityAvailable ?? ('' as unknown as number),
      minOrderQty: item?.minOrderQty ?? 1,
      harvestDate: item ? toDateInput(item.harvestDate) : isFresh ? todayInput() : '',
      processedDate: toDateInput(item?.processedDate),
      expiryDate: toDateInput(item?.expiryDate),
      packaging: item?.packaging ?? '',
      description: item?.description ?? '',
      images: item?.images ?? [],
      organicClaim: item?.organicClaim ?? false,
      isActive: item?.isActive ?? true,
    },
  });

  // Show fresh server values (e.g. stock after a new harvest) unless the farmer is mid-edit.
  useEffect(() => {
    if (!item || isDirty) return;
    reset({
      farm: '', price: item.price, unit: item.unit, packSizeGrams: item.packSizeGrams ?? '', quantityAvailable: item.quantityAvailable,
      minOrderQty: item.minOrderQty, harvestDate: toDateInput(item.harvestDate), processedDate: toDateInput(item.processedDate),
      expiryDate: toDateInput(item.expiryDate), packaging: item.packaging ?? '', description: item.description ?? '', images: item.images ?? [],
      organicClaim: item.organicClaim, isActive: item.isActive,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.updatedAt, item?.quantityAvailable]);

  const unit = watch('unit');
  const [drafting, setDrafting] = useState(false);
  // Saving while a photo is still uploading would leave that photo out.
  const [uploading, setUploading] = useState(false);
  // The phone's location for each photo taken in the app (sent so the server can check it).
  const deviceFixes = useRef<DeviceFix[]>([]);
  const photoDevice = (urls: string[]) => {
    const list = deviceFixes.current.filter((d) => urls.includes(d.url));
    return list.length ? list : undefined;
  };

  /** Keep the offer (price, unit, photos…) without a harvest; it is not shown to customers. */
  const saveDraft = async () => {
    const v = watch();
    setFormError(null);
    if (!(Number(v.price) >= 1)) return setError('price', { message: 'Enter a price to save a draft' });
    setDrafting(true);
    try {
      const res = await listingService.createDraft({
        product: product.id,
        farm: v.farm || undefined,
        price: Number(v.price),
        unit: v.unit,
        packSizeGrams: v.unit === 'packet' && v.packSizeGrams !== '' ? Number(v.packSizeGrams) : undefined,
        minOrderQty: Number(v.minOrderQty) || undefined,
        packaging: v.packaging || undefined,
        description: v.description || undefined,
        images: v.images,
        photoDevice: photoDevice(v.images),
      });
      onDraftSaved?.(res.id);
    } catch (err) {
      setFormError(applyServerErrors(err, setError, ['farm', 'price', 'unit', 'packSizeGrams', 'minOrderQty', 'packaging', 'description']));
    } finally {
      setDrafting(false);
    }
  };
  const price = Number(watch('price')) || 0;

  const onSubmit = async (v: Values) => {
    setFormError(null);
    const common = {
      price: v.price,
      unit: v.unit,
      packSizeGrams: v.unit === 'packet' && v.packSizeGrams !== '' ? v.packSizeGrams : undefined,
      quantityAvailable: v.quantityAvailable,
      minOrderQty: v.minOrderQty,
      ...(item
        ? { packaging: isFresh ? undefined : v.packaging || undefined }
        : isFresh
          ? { harvestDate: v.harvestDate }
          : { processedDate: v.processedDate, expiryDate: v.expiryDate, packaging: v.packaging || undefined }),
      description: v.description || undefined,
      images: v.images,
      photoDevice: photoDevice(v.images),
      // On an existing listing these are managed by its batches and its status buttons.
      ...(item ? {} : { organicClaim: organicAllowed && v.organicClaim, isActive: v.isActive }),
    };
    try {
      const res = item
        ? // Send only what the farmer changed: stock also changes through orders and new harvests,
          // so re-sending the number loaded earlier would overwrite those changes.
          await inventoryService.update(
            item.id,
            {
              ...(Object.fromEntries(
                Object.entries(common).filter(([k]) => dirtyFields[k as keyof Values] || (k === 'packSizeGrams' && dirtyFields.unit) || (k === 'photoDevice' && dirtyFields.images)),
              ) as typeof common),
              // The stock the farmer saw: the server refuses the new number if orders changed it since.
              ...(dirtyFields.quantityAvailable ? { quantityWas: Number(loaded?.quantityAvailable) } : {}),
            },
          )
        : await inventoryService.create({ ...common, product: product.id, farm: v.farm || undefined } as ListingPayload);
      onSaved(res.item);
    } catch (err) {
      setFormError(
        applyServerErrors(err, setError, [
          'farm', 'price', 'unit', 'packSizeGrams', 'quantityAvailable', 'minOrderQty',
          'harvestDate', 'processedDate', 'expiryDate', 'packaging', 'description',
        ]),
      );
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
      <div className="flex items-center gap-4 border border-line bg-cream p-3">
        <div className="relative h-16 w-16 shrink-0 overflow-hidden bg-sand">
          <SafeImage src={product.image} alt={product.name} fill sizes="64px" />
        </div>
        <div>
          <p className="font-semibold">{product.name}</p>
          <p className="text-xs text-soil-muted">
            {product.localName ? `${product.localName} · ` : ''}
            {isFresh ? 'Fresh vegetable' : 'Dry product'}
          </p>
        </div>
      </div>

      {formError && <Alert>{formError}</Alert>}

      {needsFarm && (
        <FormField id="farm" label="Which farm is this from?" error={errors.farm?.message}>
          <Select id="farm" invalid={!!errors.farm} {...register('farm')}>
            <option value="">Choose a farm</option>
            {farms.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </Select>
        </FormField>
      )}

      {/* Price — large inputs for easy entry on a phone */}
      <div className="grid gap-5 sm:grid-cols-2">
        <FormField id="price" label="Price (₹)" error={errors.price?.message}>
          <div className="flex">
            <span className="flex items-center border border-r-0 border-line bg-cream px-3 text-lg text-soil-muted">₹</span>
            <Input id="price" type="number" inputMode="decimal" step="0.5" min={1} className="h-12 text-lg" invalid={!!errors.price} {...register('price')} />
          </div>
        </FormField>
        <FormField id="unit" label="Per" error={errors.unit?.message}>
          <Select id="unit" className="h-12 text-base" {...register('unit')}>
            {UNITS.map((u) => (
              <option key={u} value={u}>
                {UNIT_LABELS[u]}
              </option>
            ))}
          </Select>
        </FormField>
      </div>

      {unit === 'packet' && (
        <FormField id="packSizeGrams" label="Packet weight (grams)" error={errors.packSizeGrams?.message} hint="e.g. 100, 250, 500">
          <Input id="packSizeGrams" type="number" inputMode="numeric" min={1} invalid={!!errors.packSizeGrams} {...register('packSizeGrams')} />
        </FormField>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <FormField id="quantityAvailable" label={`Stock available (${UNIT_LABELS[unit]})`} error={errors.quantityAvailable?.message}>
          <Input id="quantityAvailable" type="number" inputMode="decimal" step="0.5" min={0} className="h-12 text-lg" invalid={!!errors.quantityAvailable} {...register('quantityAvailable')} />
        </FormField>
        <FormField id="minOrderQty" label={`Smallest order (${UNIT_LABELS[unit]})`} error={errors.minOrderQty?.message}>
          <Input id="minOrderQty" type="number" inputMode="decimal" step="0.25" min={0.1} className="h-12 text-lg" invalid={!!errors.minOrderQty} {...register('minOrderQty')} />
        </FormField>
      </div>

      {price > 0 && (
        <p className="border-l-4 border-leaf bg-sprout px-4 py-2.5 text-sm text-leaf-dark">
          Customers will see <strong>{formatINR(price)}</strong> per {UNIT_LABELS[unit]}.
        </p>
      )}

      {/* Freshness: the first harvest. Later harvests are recorded as batches. */}
      {item ? (
        !isFresh && (
          <FormField id="packaging" label="Packaging" error={errors.packaging?.message} hint="e.g. Kraft paper pouch, glass jar">
            <Input id="packaging" {...register('packaging')} />
          </FormField>
        )
      ) : isFresh ? (
        <FormField id="harvestDate" label="Harvest date" error={errors.harvestDate?.message} hint="Fresher produce is shown higher to customers.">
          <Input id="harvestDate" type="date" max={todayInput()} invalid={!!errors.harvestDate} {...register('harvestDate')} />
        </FormField>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2">
          <FormField id="processedDate" label="Dried / packed on" error={errors.processedDate?.message}>
            <Input id="processedDate" type="date" max={todayInput()} invalid={!!errors.processedDate} {...register('processedDate')} />
          </FormField>
          <FormField id="expiryDate" label="Best before" error={errors.expiryDate?.message}>
            <Input id="expiryDate" type="date" min={todayInput()} invalid={!!errors.expiryDate} {...register('expiryDate')} />
          </FormField>
          <div className="sm:col-span-2">
            <FormField id="packaging" label="Packaging" error={errors.packaging?.message} hint="e.g. Kraft paper pouch, glass jar">
              <Input id="packaging" {...register('packaging')} />
            </FormField>
          </div>
        </div>
      )}

      <FormField id="description" label="Notes for customers (optional)" error={errors.description?.message}>
        <Textarea id="description" rows={3} placeholder="Variety, taste, how it was grown…" {...register('description')} />
      </FormField>

      <FormField
        id="images"
        label="Photos of your produce"
        error={errors.images?.message}
        hint="Required. Take the photo at your farm: its location is checked against your farm, and photos taken elsewhere are refused."
      >
        <Controller control={control} name="images" render={({ field }) => <ImageListInput
              kind="product"
              max={6}
              value={field.value}
              onChange={field.onChange}
              onBusyChange={setUploading}
              geo={{
                // The farm the photo must be taken at: the chosen farm, the only farm, or the listing's farm.
                farmId: item ? (typeof item.farm === 'string' ? item.farm : item.farm.id) : watch('farm') || (farms.length === 1 ? farms[0]!.id : null),
                initial: item?.photoChecks,
                onDeviceFix: (fix) => deviceFixes.current.push(fix),
              }}
            />} />
      </FormField>

      {!item && (
        <div className="grid gap-3 sm:grid-cols-2">
          {organicAllowed ? (
            <Controller
              control={control}
              name="organicClaim"
              render={({ field }) => (
                <Switch id="organicClaim" checked={field.value} onChange={field.onChange} label="Certified organic" description="Covered by your verified organic certificate" />
              )}
            />
          ) : (
            <p className="border border-line p-4 text-xs text-soil-muted">To sell as organic, add your organic certificate under Verification. It must be verified first.</p>
          )}
          <Controller
            control={control}
            name="isActive"
            render={({ field }) => (
              <Switch id="isActive" checked={field.value} onChange={field.onChange} label="Put on sale when approved" description="Turn off to keep it paused" />
            )}
          />
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="lg" loading={isSubmitting} disabled={uploading || (item ? !isDirty : false)}>
          {uploading ? 'Uploading photos…' : item ? 'Save changes' : 'Submit for sale'}
        </Button>
        {!item && onDraftSaved && (
          <Button type="button" size="lg" variant="outline" loading={drafting} disabled={uploading} onClick={saveDraft}>
            Save as draft
          </Button>
        )}
        {onCancel && (
          <Button type="button" size="lg" variant="ghost" onClick={onCancel}>
            {item ? 'Cancel' : 'Choose a different product'}
          </Button>
        )}
      </div>
    </form>
  );
}
