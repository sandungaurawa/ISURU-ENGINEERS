'use client';

import {
  Layers,
  Ruler,
  Plus,
  Search,
  ChevronDown,
  RefreshCw,
  Pencil,
  Power,
  X,
  Flame,
  Shapes,
} from 'lucide-react';
import Image from 'next/image';
import { priority, workshopOrder } from '@/lib/workshopMaterials';
import { convertLength, scale, formatLength } from '@/lib/length';
import LengthInput from './LengthInput';
import { useEffect, useMemo, useState, useRef } from 'react';
import type { FormEvent } from 'react';

type Subcategory = {
  id: string;
  name: string;
  category_id: string;
  image_url: string | null;
  is_active: boolean;
};

type Category = {
  id: string;
  name: string;
  image_url: string | null;
  is_active: boolean;
  subcategories: Subcategory[];
};

type StandardSize = {
  id: string;
  subcategory_id: string;
  size_name: string;
  suggested_sku: string | null;
  width: number | null;
  height: number | null;
  diameter: number | null;
  thickness_mm: number | null;
  dimension_unit: string;
  length_value: number | null;
  length_unit: string;
  cross_sectional_area_mm2: number | null;
  core_count: number | null;
  capacity_value: number | null;
  capacity_unit: string | null;
  specification: string | null;
  sort_order: number;
  is_active: boolean;
};

type SizeForm = {
  subcategory_id: string;
  size_name: string;
  suggested_sku: string;
  width: string;
  height: string;
  diameter: string;
  thickness_mm: string;
  dimension_unit: string;
  length_value: string;
  length_unit: string;
  cross_sectional_area_mm2: string;
  core_count: string;
  capacity_value: string;
  capacity_unit: string;
  specification: string;
  sort_order: string;
};

type GroupedSubcategory = Subcategory & {
  category_name: string;
  sizes: StandardSize[];
};

type GroupedCategory = Omit<Category, 'subcategories'> & {
  subcategories: GroupedSubcategory[];
};

const emptyForm: SizeForm = {
  subcategory_id: '',
  size_name: '',
  suggested_sku: '',
  width: '',
  height: '',
  diameter: '',
  thickness_mm: '',
  dimension_unit: 'inch',
  length_value: '',
  length_unit: 'mm',
  cross_sectional_area_mm2: '',
  core_count: '',
  capacity_value: '',
  capacity_unit: 'L',
  specification: '',
  sort_order: '0',
};

const dimensionUnits = ['inch', 'mm', 'cm', 'feet'];
const capacityUnits = ['ml', 'L', 'gallon'];

function toNumberOrNull(value: string): number | null {
  if (value.trim() === '') return null;

  const number = Number(value);

  return Number.isFinite(number) ? number : null;
}

function dimension(value: number, unit: string) {
  if (!unit || !scale(unit)) return [value, unit].join(' ');
  const inches = convertLength(value, unit, 'inch');
  const mm = convertLength(value, unit, 'mm');
  const rounded = Number(inches.toFixed(4));
  const fraction: Record<number, string> = { 0.25: '¼', 0.5: '½', 0.75: '¾' };
  const part = fraction[inches % 1];
  const label = part ? (Math.floor(inches) || '') + part : String(rounded);
  const approx = scale(unit) !== 25.4 && rounded !== inches;
  return (
    (approx ? '≈ ' : '') + (scale(unit) === 25.4 && !part ? value : label) + '″ · ' + mm + ' mm'
  );
}
function measurements(size: StandardSize) {
  const items: [string, string][] = [];
  if (size.width != null) items.push(['Width', dimension(size.width, size.dimension_unit)]);
  if (size.height != null) items.push(['Height', dimension(size.height, size.dimension_unit)]);
  if (size.diameter != null)
    items.push(['Diameter', dimension(size.diameter, size.dimension_unit)]);
  if (size.thickness_mm != null) items.push(['Thickness', dimension(size.thickness_mm, 'mm')]);
  if (size.length_value != null)
    items.push(['Length', formatLength(size.length_value, size.length_unit)]);
  if (size.core_count != null) items.push(['Cores', String(size.core_count)]);
  if (size.cross_sectional_area_mm2 != null)
    items.push(['Area', size.cross_sectional_area_mm2 + ' mm²']);
  if (size.capacity_value != null)
    items.push(['Capacity', size.capacity_value + ' ' + (size.capacity_unit ?? '')]);
  return items;
}
function normalize(text: string) {
  return text.toLowerCase().replace(/[″"”]/g, '').replace(/×/g, 'x').replace(/\s+/g, '');
}

export default function StandardMaterialSizesManagement({ userRole }: { userRole: string }) {
  const canManage = ['admin', 'manager'].includes(userRole);

  const dialog = useRef<HTMLDialogElement>(null);
  const [formCategory, setFormCategory] = useState('');
  const [showExtra, setShowExtra] = useState(false);
  const [suggestion, setSuggestion] = useState<{ id: string; code: string } | null>(null);
  const [manualCode, setManualCode] = useState(false);
  const [codeRetry, retryCode] = useState(0);
  const [categories, setCategories] = useState<Category[]>([]);
  const [sizes, setSizes] = useState<StandardSize[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedSubcategory, setSelectedSubcategory] = useState('');
  const [expandedSubcategories, setExpandedSubcategories] = useState<Record<string, boolean>>({});

  const [includeInactive, setIncludeInactive] = useState(false);
  const [search, setSearch] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editingSize, setEditingSize] = useState<StandardSize | null>(null);

  const [form, setForm] = useState<SizeForm>(emptyForm);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function loadCategories() {
      try {
        const response = await fetch('/api/categories');
        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.message || 'Failed to load categories.');
        }

        if (!cancelled) {
          setCategories(workshopOrder<Category>(result.categories ?? []));
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load categories.');
        }
      }
    }

    loadCategories();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadSizes() {
      try {
        const params = new URLSearchParams();

        if (selectedSubcategory) {
          params.set('subcategory_id', selectedSubcategory);
        }

        if (includeInactive) {
          params.set('include_inactive', 'true');
        }

        const response = await fetch(`/api/standard-material-sizes?${params.toString()}`);

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.message || 'Failed to load standard sizes.');
        }

        if (!cancelled) {
          setSizes(result.sizes ?? []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load standard sizes.');
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadSizes();

    return () => {
      cancelled = true;
    };
  }, [selectedSubcategory, includeInactive, refreshKey]);

  useEffect(() => {
    const modal = dialog.current;
    if (!showForm || !modal) return;
    modal.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      modal.close();
      document.body.style.overflow = previous;
    };
  }, [showForm]);
  const suggestionId = showForm && !manualCode ? form.subcategory_id : '';
  const suggested = suggestion?.id === suggestionId ? suggestion.code : undefined;
  const waitingForCode = Boolean(suggestionId && suggested === undefined);
  const materialCode = manualCode ? form.suggested_sku : (suggested ?? '');

  useEffect(() => {
    if (!suggestionId) return;
    const controller = new AbortController();
    async function suggest() {
      let code = '';
      try {
        const response = await fetch(
          '/api/standard-material-sizes/suggestion?subcategory_id=' +
            encodeURIComponent(suggestionId),
          { signal: controller.signal, cache: 'no-store' },
        );
        if (response.ok) code = (await response.json()).code || '';
      } catch {
        // Keep manual entry available if the suggestion service is unavailable.
      }
      if (!controller.signal.aborted) setSuggestion({ id: suggestionId, code });
    }
    void suggest();
    return () => controller.abort();
  }, [suggestionId, codeRetry]);

  const availableSubcategories = useMemo(() => {
    return categories
      .filter((category) => !selectedCategory || category.id === selectedCategory)
      .flatMap((category) =>
        (category.subcategories ?? [])
          .filter((subcategory) => subcategory.is_active)
          .map((subcategory) => ({
            ...subcategory,
            category_name: category.name,
          })),
      );
  }, [categories, selectedCategory]);

  const formSubcategories = useMemo(() => {
    return categories.flatMap((category) =>
      (category.subcategories ?? [])
        .filter((subcategory) => subcategory.is_active)
        .map((subcategory) => ({
          ...subcategory,
          category_name: category.name,
        })),
    );
  }, [categories]);

  const filteredSizes = useMemo(() => {
    const keyword = normalize(search);

    return sizes.filter((size) => {
      const subcategory = categories
        .flatMap((category) => category.subcategories ?? [])
        .find((item) => item.id === size.subcategory_id);

      const category = categories.find((item) => item.id === subcategory?.category_id);

      if (selectedCategory && category?.id !== selectedCategory) {
        return false;
      }

      if (!keyword) return true;

      const searchable = [
        size.size_name,
        size.suggested_sku ?? '',
        size.specification ?? '',
        subcategory?.name ?? '',
        category?.name ?? '',
        size.width,
        size.height,
        size.diameter,
        size.thickness_mm,
        size.length_value,
        size.cross_sectional_area_mm2,
        size.core_count,
        size.capacity_value,
        size.width != null && size.height != null ? size.width + 'x' + size.height : '',
        ...measurements(size).map(([, value]) => value),
      ];

      return searchable.some(
        (value) => value != null && normalize(String(value)).includes(keyword),
      );
    });
  }, [sizes, categories, selectedCategory, search]);

  const groupedSizes = useMemo<GroupedCategory[]>(() => {
    return categories
      .filter((category) => !selectedCategory || category.id === selectedCategory)
      .map((category) => ({
        ...category,
        subcategories: (category.subcategories ?? [])
          .filter(
            (subcategory) =>
              subcategory.is_active &&
              (!selectedSubcategory || subcategory.id === selectedSubcategory),
          )
          .map((subcategory) => ({
            ...subcategory,
            category_name: category.name,
            sizes: filteredSizes
              .filter((size) => size.subcategory_id === subcategory.id)
              .sort(
                (a, b) => a.sort_order - b.sort_order || a.size_name.localeCompare(b.size_name),
              ),
          }))
          .filter((subcategory) => subcategory.sizes.length > 0),
      }))
      .filter((category) => category.subcategories.length > 0);
  }, [categories, filteredSizes, selectedCategory, selectedSubcategory]);

  function updateForm(field: keyof SizeForm, value: string) {
    setForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  }

  function openAddForm(subcategoryId = selectedSubcategory) {
    setSuggestion(null);
    setManualCode(false);
    setEditingSize(null);
    setFormCategory(
      formSubcategories.find((sub) => sub.id === subcategoryId)?.category_id || selectedCategory,
    );
    setShowExtra(false);
    setForm({
      ...emptyForm,
      subcategory_id: subcategoryId,
    });

    setError('');
    setSuccess('');
    setShowForm(true);
  }

  function openEditForm(size: StandardSize) {
    setSuggestion(null);
    setManualCode(Boolean(size.suggested_sku?.trim()));
    setEditingSize(size);
    setFormCategory(
      formSubcategories.find((sub) => sub.id === size.subcategory_id)?.category_id || '',
    );
    setShowExtra(false);

    setForm({
      subcategory_id: size.subcategory_id,
      size_name: size.size_name ?? '',
      suggested_sku: size.suggested_sku ?? '',
      width: size.width?.toString() ?? '',
      height: size.height?.toString() ?? '',
      diameter: size.diameter?.toString() ?? '',
      thickness_mm: size.thickness_mm?.toString() ?? '',
      dimension_unit: size.dimension_unit || 'inch',
      length_value: size.length_value?.toString() ?? '',
      length_unit: size.length_unit || 'mm',
      cross_sectional_area_mm2: size.cross_sectional_area_mm2?.toString() ?? '',
      core_count: size.core_count?.toString() ?? '',
      capacity_value: size.capacity_value?.toString() ?? '',
      capacity_unit: size.capacity_unit || 'L',
      specification: size.specification ?? '',
      sort_order: size.sort_order?.toString() ?? '0',
    });

    setError('');
    setSuccess('');
    setShowForm(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!canManage || saving || waitingForCode) return;

    setError('');
    setSuccess('');

    if (!form.subcategory_id) {
      setError('Please select a subcategory.');
      return;
    }

    if (!form.size_name.trim()) {
      setError('Please enter a size name.');
      return;
    }

    if (materialCode.trim().length > 100) {
      setError('Material code cannot exceed 100 characters.');
      return;
    }

    const numericFields = [
      form.width,
      form.height,
      form.diameter,
      form.thickness_mm,
      form.length_value,
      form.cross_sectional_area_mm2,
      form.core_count,
      form.capacity_value,
      form.sort_order,
    ];

    for (const value of numericFields) {
      if (value.trim() === '') continue;

      const number = Number(value);

      if (!Number.isFinite(number) || number < 0) {
        setError('Please enter valid non-negative measurement values.');
        return;
      }
    }

    if (form.core_count.trim() !== '' && !Number.isInteger(Number(form.core_count))) {
      setError('Core count must be a whole number.');
      return;
    }

    if (form.sort_order.trim() !== '' && !Number.isInteger(Number(form.sort_order))) {
      setError('Sort order must be a whole number.');
      return;
    }

    const payload = {
      subcategory_id: form.subcategory_id,
      size_name: form.size_name.trim(),
      suggested_sku: materialCode.trim() || null,

      width: toNumberOrNull(form.width),
      height: toNumberOrNull(form.height),
      diameter: toNumberOrNull(form.diameter),
      thickness_mm: toNumberOrNull(form.thickness_mm),
      dimension_unit: form.dimension_unit,

      length_value: toNumberOrNull(form.length_value),
      length_unit: form.length_unit,

      cross_sectional_area_mm2: toNumberOrNull(form.cross_sectional_area_mm2),

      core_count: toNumberOrNull(form.core_count),

      capacity_value: toNumberOrNull(form.capacity_value),
      capacity_unit: form.capacity_value.trim() ? form.capacity_unit : null,

      specification: form.specification.trim() || null,

      sort_order: Number(form.sort_order || 0),
    };

    setSaving(true);

    try {
      const response = await fetch('/api/standard-material-sizes', {
        method: editingSize ? 'PATCH' : 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(editingSize ? { ...payload, id: editingSize.id } : payload),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Failed to save standard size.');
      }

      setSuccess(
        editingSize ? 'Standard size updated successfully.' : 'Standard size created successfully.',
      );

      setShowForm(false);
      setEditingSize(null);
      setForm(emptyForm);

      setLoading(true);
      setRefreshKey((previous) => previous + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(size: StandardSize) {
    if (!canManage) return;

    const action = size.is_active ? 'deactivate' : 'activate';

    if (!window.confirm(`Are you sure you want to ${action} "${size.size_name}"?`)) {
      return;
    }

    setError('');
    setSuccess('');

    try {
      const response = await fetch('/api/standard-material-sizes', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          id: size.id,
          is_active: !size.is_active,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Failed to update status.');
      }

      setSuccess(`Standard size ${action}d successfully.`);

      setLoading(true);
      setRefreshKey((previous) => previous + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    }
  }

  const selectedType = formSubcategories.find((sub) => sub.id === form.subcategory_id);
  const kind = selectedType?.name.toLowerCase() ?? '';
  const cable = /cable|electrical wire/.test(kind);
  const liquid = /paint|thinner|primer|solvent|adhesive/.test(kind);
  const round =
    /round|rod|pipe|disc|disk|electrode|tube/.test(kind) && !/square|box|rectangular/.test(kind);
  const rectangular = /box|square|rectangular|angle|channel|sheet|plate|flat bar/.test(kind);
  const other = !round && !rectangular && !liquid && !cable;
  const dims = [
    ['width', 'Width', rectangular || other],
    ['height', 'Height', rectangular || other],
    ['diameter', 'Diameter', round || other],
    ['thickness_mm', 'Thickness', rectangular || other || /pipe|tube|disk|disc/.test(kind)],
  ] as const;
  const unit = form.dimension_unit;
  const sizeLabel = [
    [form.width, form.height].filter(Boolean).join(' × ') +
      (form.width || form.height ? ' ' + unit : ''),
    form.diameter && 'Ø ' + form.diameter + ' ' + unit,
    form.thickness_mm && form.thickness_mm + ' mm thick',
    form.length_value && formatLength(Number(form.length_value), form.length_unit),
    form.cross_sectional_area_mm2 && form.cross_sectional_area_mm2 + ' mm²',
    form.core_count && form.core_count + ' core',
    form.capacity_value && form.capacity_value + ' ' + form.capacity_unit,
  ]
    .filter(Boolean)
    .join(' · ');
  function changeUnit(next: string) {
    setForm((prev) => {
      const changed = { ...prev, dimension_unit: next };
      for (const key of ['width', 'height', 'diameter'] as const) {
        if (prev[key] && scale(prev.dimension_unit))
          changed[key] = String(convertLength(Number(prev[key]), prev.dimension_unit, next));
      }
      return changed;
    });
  }
  const total = groupedSizes.reduce(
    (sum, c) => sum + c.subcategories.reduce((n, sub) => n + sub.sizes.length, 0),
    0,
  );
  const filters = Boolean(selectedCategory || selectedSubcategory || search || includeInactive);
  const field =
    'block w-full min-w-0 rounded-lg border border-(--brand-line) bg-white px-3 py-2.5 text-sm font-normal focus:outline-(--brand-brown)';
  const button =
    'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-(--brand-line) bg-white px-3 text-sm font-medium text-(--brand-brown-dark) hover:bg-(--brand-sand) disabled:opacity-50';
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Standard Material Sizes</h1>
          <p className="mt-1 text-sm text-stone-600">
            Find a material by name, code or dimensions. Approximate conversions are marked ≈.
          </p>
        </div>
        {canManage && (
          <button
            onClick={() => openAddForm()}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-(--brand-brown) px-4 text-sm font-semibold text-white hover:bg-(--brand-brown-dark)"
          >
            <Plus size={17} />
            Add Standard Size
          </button>
        )}
      </header>
      {error && !showForm && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}
      {success && (
        <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-800">
          {success}
        </p>
      )}
      <section className="space-y-4 rounded-2xl border border-(--brand-line) bg-white p-4 shadow-sm sm:p-5">
        <div className="grid gap-3 text-sm font-medium sm:grid-cols-2 xl:grid-cols-[1.4fr_1fr_1fr]">
          <label className="min-w-0 sm:col-span-2 xl:col-span-1">
            Search
            <span className="relative mt-1.5 block">
              <Search size={17} className="absolute left-3 top-3 text-stone-500" />
              <input
                type="search"
                className={field + ' pl-10'}
                placeholder="Box bar, 2 x 1, material code…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </span>
          </label>
          <label className="min-w-0">
            Category
            <select
              className={field + ' mt-1.5'}
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value);
                setSelectedSubcategory('');
              }}
            >
              <option value="">All Categories</option>
              {categories
                .filter((c) => c.is_active)
                .map((c) => (
                  <option value={c.id} key={c.id}>
                    {c.name}
                  </option>
                ))}
            </select>
          </label>
          <label className="min-w-0">
            Subcategory
            <select
              className={field + ' mt-1.5'}
              value={selectedSubcategory}
              onChange={(e) => {
                setLoading(true);
                setSelectedSubcategory(e.target.value);
              }}
            >
              <option value="">All Subcategories</option>
              {availableSubcategories.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {categories
            .filter((c) => c.is_active && priority(c.name) < 2)
            .map((c) => (
              <button
                key={c.id}
                className={button + ' aria-pressed:bg-(--brand-brown) aria-pressed:text-white'}
                aria-pressed={selectedCategory === c.id}
                onClick={() => {
                  setSelectedCategory(selectedCategory === c.id ? '' : c.id);
                  setSelectedSubcategory('');
                }}
              >
                {priority(c.name) === 0 ? <Layers size={16} /> : <Flame size={16} />}
                {c.name}
              </button>
            ))}
          {canManage && (
            <label className="flex min-h-10 items-center gap-2 text-sm sm:ml-auto">
              <input
                type="checkbox"
                className="size-4 accent-(--brand-brown)"
                checked={includeInactive}
                onChange={(e) => {
                  setLoading(true);
                  setIncludeInactive(e.target.checked);
                }}
              />
              Show inactive sizes
            </label>
          )}
          {filters && (
            <button
              className={button}
              onClick={() => {
                setSelectedCategory('');
                setSelectedSubcategory('');
                setSearch('');
                setIncludeInactive(false);
              }}
            >
              <X size={15} />
              Clear filters
            </button>
          )}
        </div>
      </section>
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold">
          <Ruler size={19} className="text-(--brand-brown)" />
          Sizes found{' '}
          <span role="status" className="rounded-full bg-(--brand-sand) px-3 py-1 text-sm">
            {loading ? '…' : total}
          </span>
        </h2>
        <button
          className={button}
          disabled={loading}
          onClick={() => {
            setLoading(true);
            setError('');
            setRefreshKey((n) => n + 1);
          }}
        >
          <RefreshCw size={15} />
          Refresh
        </button>
      </div>
      {loading ? (
        <p role="status">Loading standard sizes…</p>
      ) : !total && !error ? (
        <div className="rounded-xl bg-white p-8 text-center">
          No matching sizes. Try another material or clear the filters.
        </div>
      ) : (
        groupedSizes.map((category) => (
          <details
            key={category.id + (search.trim() ? 'search' : '')}
            open={Boolean(search.trim() || selectedCategory || selectedSubcategory)}
            className="group rounded-2xl border border-(--brand-line) bg-white shadow-sm"
          >
            <summary className="flex cursor-pointer list-none items-center gap-3 rounded-2xl p-3 hover:bg-stone-50 sm:p-4">
              <span className="relative grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl border border-(--brand-line) bg-(--brand-sand) text-(--brand-brown) sm:size-20">
                {category.image_url ? (
                  <Image
                    src={category.image_url}
                    alt=""
                    width={160}
                    height={160}
                    unoptimized
                    className="h-full w-full object-contain"
                  />
                ) : priority(category.name) === 1 ? (
                  <Flame size={26} />
                ) : (
                  <Layers size={26} />
                )}
              </span>
              <span className="min-w-0 flex-1 wrap-anywhere">
                <strong>{category.name}</strong>
                <span className="mt-1 block text-xs text-stone-600">
                  {category.subcategories
                    .slice(0, 4)
                    .map((sub) => sub.name)
                    .join(' · ')}
                  {category.subcategories.length > 4 ? '…' : ''}
                </span>
              </span>
              <span className="rounded-full bg-(--brand-sand) px-2 py-1 text-xs font-semibold">
                {category.subcategories.reduce((n, sub) => n + sub.sizes.length, 0)} sizes
              </span>
              <ChevronDown
                size={18}
                className="shrink-0 transition-transform group-open:rotate-180"
              />
            </summary>
            <div className="space-y-2 border-t border-(--brand-line) bg-stone-50/50 p-3 sm:p-4">
              {category.subcategories.map((sub) => (
                <details
                  key={sub.id}
                  open={
                    selectedSubcategory === sub.id ||
                    Boolean(search.trim()) ||
                    Boolean(expandedSubcategories[sub.id])
                  }
                  onToggle={(event) => {
                    if (selectedSubcategory !== sub.id && !search.trim()) {
                      const isOpen = event.currentTarget.open
                      setExpandedSubcategories((current) => ({
                        ...current,
                        [sub.id]: isOpen,
                      }));
                    }
                  }}
                  className="group/subcategory overflow-hidden rounded-xl border border-(--brand-line) bg-white"
                >
                  <summary className="flex cursor-pointer list-none items-center gap-3 p-3 hover:bg-stone-50 sm:p-4">
                    <span className="relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-lg border border-(--brand-line) bg-(--brand-sand) text-(--brand-brown) sm:size-16">
                      {sub.image_url ? (
                        <Image
                          src={sub.image_url}
                          alt=""
                          width={128}
                          height={128}
                          unoptimized
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <Shapes size={22} />
                      )}
                    </span>
                    <span className="min-w-0 flex-1 wrap-anywhere">
                      <strong>{sub.name}</strong>
                      <span className="mt-0.5 block text-xs text-stone-600">
                        View standard sizes for this material type
                      </span>
                    </span>
                    <span className="shrink-0 rounded-full bg-(--brand-sand) px-2 py-1 text-xs font-semibold">
                      {sub.sizes.length} sizes
                    </span>
                    <ChevronDown
                      size={18}
                      className="shrink-0 transition-transform group-open/subcategory:rotate-180"
                    />
                  </summary>
                  <section className="border-t border-(--brand-line) p-4 sm:p-5">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-semibold wrap-anywhere">Standard sizes for {sub.name}</h3>
                      {canManage && (
                        <button className={button} onClick={() => openAddForm(sub.id)}>
                          <Plus size={15} />
                          Add size
                        </button>
                      )}
                    </div>
                    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                      {sub.sizes.map((size) => {
                        const dims = measurements(size);
                        return (
                          <article
                            key={size.id}
                            className="flex min-w-0 flex-col gap-3 rounded-xl border border-(--brand-line) p-4 wrap-anywhere hover:border-(--brand-brown)"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <h4 className="font-semibold">{size.size_name}</h4>
                                {size.suggested_sku && (
                                  <p className="mt-1 font-mono text-xs font-semibold text-(--brand-brown-dark)">
                                    {size.suggested_sku}
                                  </p>
                                )}
                              </div>
                              <span
                                className={
                                  'shrink-0 rounded-full px-2 py-1 text-xs font-medium ' +
                                  (size.is_active
                                    ? 'bg-green-50 text-green-800'
                                    : 'bg-stone-100 text-stone-600')
                                }
                              >
                                {size.is_active ? 'Active' : 'Inactive'}
                              </span>
                            </div>
                            {dims.length > 0 && (
                              <dl className="divide-y divide-(--brand-sand) rounded-lg bg-stone-50 px-3 text-sm tabular-nums">
                                {dims.map(([label, value]) => (
                                  <div
                                    key={label}
                                    className="flex flex-wrap items-baseline justify-between gap-1 py-2"
                                  >
                                    <dt className="text-xs text-stone-600">{label}</dt>
                                    <dd className="font-medium">{value}</dd>
                                  </div>
                                ))}
                            </dl>
                          )}
                          {size.specification && (
                            <p className="text-sm text-stone-700">
                              <span className="block text-xs text-stone-500">Specification</span>
                              {size.specification}
                            </p>
                          )}
                          {canManage && (
                            <div className="mt-auto flex flex-wrap gap-2 border-t border-(--brand-sand) pt-3">
                              <button className={button} onClick={() => openEditForm(size)}>
                                <Pencil size={15} />
                                Edit
                              </button>
                              <button
                                className={
                                  button +
                                  (size.is_active
                                    ? ' text-red-700 hover:bg-red-50'
                                    : ' text-green-800 hover:bg-green-50')
                                }
                                onClick={() => toggleStatus(size)}
                              >
                                <Power size={15} />
                                {size.is_active ? 'Deactivate' : 'Activate'}
                              </button>
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                  </section>
              </details>
            ))}
            </div>
          </details>
        ))
      )}

      {showForm && (
        <dialog
          ref={dialog}
          aria-labelledby="size-dialog-title"
          onCancel={(e) => {
            e.preventDefault();
            if (!saving) {
              setShowForm(false);
              setError('');
            }
          }}
          className="fixed inset-0 m-auto max-h-none w-[min(94vw,48rem)] max-w-none overflow-hidden rounded-2xl bg-white text-(--brand-charcoal) shadow-xl backdrop:bg-black/50"
        >
          <form className="flex max-h-[92dvh] flex-col" onSubmit={handleSubmit}>
            <header className="flex shrink-0 items-center justify-between gap-3 border-b border-(--brand-line) px-4 py-3 sm:px-6">
              <h2 id="size-dialog-title" className="flex items-center gap-3 text-lg font-bold">
                <Ruler className="text-(--brand-brown)" size={21} />
                {editingSize ? 'Edit Standard Size' : 'Add Standard Size'}
              </h2>
              <button
                type="button"
                aria-label="Close"
                disabled={saving}
                onClick={() => {
                  setShowForm(false);
                  setError('');
                }}
                className="rounded-lg p-2 hover:bg-(--brand-sand)"
              >
                <X size={20} />
              </button>
            </header>
            <div className="min-h-0 overflow-y-auto overscroll-contain">
              <fieldset disabled={saving} className="min-w-0 space-y-5 p-4 text-sm sm:p-6">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="min-w-0 font-medium">
                    Category
                    <select
                      className={field + ' mt-1'}
                      value={formCategory}
                      onChange={(e) => {
                        setFormCategory(e.target.value);
                        updateForm('subcategory_id', '');
                        setShowExtra(false);
                      }}
                    >
                      <option value="">All Categories</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="min-w-0 font-medium">
                    Subcategory *
                    <select
                      className={field + ' mt-1'}
                      required
                      value={form.subcategory_id}
                      onChange={(e) => {
                        const sub = formSubcategories.find((item) => item.id === e.target.value);
                        updateForm('subcategory_id', e.target.value);
                        if (sub) setFormCategory(sub.category_id);
                        setShowExtra(false);
                      }}
                    >
                      <option value="">Select Subcategory</option>
                      {formSubcategories
                        .filter((sub) => !formCategory || sub.category_id === formCategory)
                        .map((sub) => (
                          <option key={sub.id} value={sub.id}>
                            {formCategory ? sub.name : sub.category_name + ' — ' + sub.name}
                          </option>
                        ))}
                    </select>
                  </label>
                </div>
                <section className="space-y-3 rounded-xl border border-(--brand-line) bg-stone-50 p-3 sm:p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-semibold wrap-anywhere">
                      {selectedType?.name || 'Material'} measurements
                    </h3>
                    <button
                      type="button"
                      aria-pressed={showExtra}
                      onClick={() => setShowExtra(!showExtra)}
                      className="min-h-9 font-semibold text-(--brand-brown) hover:underline"
                    >
                      {showExtra ? 'Show relevant fields' : 'All measurements'}
                    </button>
                  </div>
                  <p className="text-xs text-stone-600">
                    Leave unused measurements blank. Changing the dimension unit converts existing
                    values.
                  </p>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {(showExtra ||
                      round ||
                      rectangular ||
                      other ||
                      form.width ||
                      form.height ||
                      form.diameter) && (
                      <label className="col-span-2 sm:col-span-1">
                        Dimension unit
                        <select
                          className={field + ' mt-1'}
                          value={unit}
                          onChange={(e) => changeUnit(e.target.value)}
                        >
                          {dimensionUnits.map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    {dims.map(
                      ([key, label, relevant]) =>
                        (showExtra || relevant || form[key]) && (
                          <label key={key} className="min-w-0">
                            {label} ({key === 'thickness_mm' ? 'mm' : unit})
                            <input
                              className={field + ' mt-1'}
                              type="number"
                              min="0"
                              step="any"
                              value={form[key]}
                              onChange={(e) => updateForm(key, e.target.value)}
                              placeholder={
                                key === 'thickness_mm'
                                  ? 'e.g. 1.6'
                                  : unit === 'inch'
                                    ? 'e.g. 1.5'
                                    : 'Optional'
                              }
                            />
                          </label>
                        ),
                    )}
                  </div>
                  {unit === 'inch' && (round || rectangular || other || showExtra) && (
                    <p className="text-xs text-stone-600">
                      ¼ = 0.25 · ½ = 0.5 · ¾ = 0.75 · 1½ = 1.5
                    </p>
                  )}
                  {(showExtra || !liquid || form.length_value) && (
                    <LengthInput
                      label="Length"
                      value={form.length_value}
                      unit={form.length_unit}
                      change={(length_value, length_unit) =>
                        setForm((prev) => ({ ...prev, length_value, length_unit }))
                      }
                    />
                  )}
                  {(showExtra || cable || form.core_count || form.cross_sectional_area_mm2) && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label>
                        Cross-sectional area (mm²)
                        <input
                          type="number"
                          min="0"
                          step="any"
                          className={field + ' mt-1'}
                          value={form.cross_sectional_area_mm2}
                          onChange={(e) => updateForm('cross_sectional_area_mm2', e.target.value)}
                        />
                      </label>
                      <label>
                        Core count
                        <input
                          type="number"
                          min="0"
                          step="1"
                          className={field + ' mt-1'}
                          value={form.core_count}
                          onChange={(e) => updateForm('core_count', e.target.value)}
                        />
                      </label>
                    </div>
                  )}
                  {(showExtra || liquid || form.capacity_value) && (
                    <div className="grid grid-cols-2 gap-3">
                      <label>
                        Capacity
                        <input
                          type="number"
                          min="0"
                          step="any"
                          className={field + ' mt-1'}
                          value={form.capacity_value}
                          onChange={(e) => updateForm('capacity_value', e.target.value)}
                        />
                      </label>
                      <label>
                        Capacity unit
                        <select
                          className={field + ' mt-1'}
                          value={form.capacity_unit}
                          onChange={(e) => updateForm('capacity_unit', e.target.value)}
                        >
                          {capacityUnits.map((u) => (
                            <option key={u}>{u}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                  )}
                </section>
                <div className="grid gap-3 sm:grid-cols-[1.6fr_1fr]">
                  <label className="font-medium">
                    Size Name *
                    <input
                      className={field + ' mt-1'}
                      required
                      maxLength={150}
                      value={form.size_name}
                      onChange={(e) => updateForm('size_name', e.target.value)}
                      placeholder="e.g. 2 × 1 inch · 1.6 mm thick"
                    />
                  </label>
                  <div>
                    <label htmlFor="size-code" className="font-medium">
                      Material code (SKU)
                    </label>
                    <input
                      id="size-code"
                      className={field + ' mt-1'}
                      maxLength={100}
                      value={materialCode}
                      onChange={(e) => {
                        setManualCode(true);
                        updateForm('suggested_sku', e.target.value);
                      }}
                      placeholder={waitingForCode ? 'Checking codes…' : 'Optional'}
                    />
                    {form.subcategory_id && (
                      <div className="mt-1 text-xs text-(--brand-brown)" role="status">
                        {manualCode || suggested === '' ? (
                          <>
                            {!manualCode && <span>Suggestion unavailable. </span>}
                            <button
                              type="button"
                              className="font-semibold underline"
                              onClick={() => {
                                setSuggestion(null);
                                retryCode((n) => n + 1);
                                setManualCode(false);
                              }}
                            >
                              {manualCode ? 'Suggest code' : 'Retry'}
                            </button>
                          </>
                        ) : suggested ? (
                          'Auto-suggested · Editable'
                        ) : null}
                      </div>
                    )}
                  </div>
                </div>
                {sizeLabel && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-(--brand-sand) p-3">
                    <span className="min-w-0 flex-1 basis-52 font-medium wrap-anywhere">
                      {sizeLabel}
                    </span>
                    <button
                      type="button"
                      className={button}
                      disabled={sizeLabel.length > 150 || form.size_name === sizeLabel}
                      onClick={() => updateForm('size_name', sizeLabel)}
                    >
                      Use as name
                    </button>
                  </div>
                )}
                <details open={Boolean(editingSize?.specification || editingSize?.sort_order)}>
                  <summary className="cursor-pointer py-2 font-semibold text-(--brand-brown)">
                    Specification & display order
                  </summary>
                  <div className="mt-2 grid gap-3 sm:grid-cols-[1fr_9rem]">
                    <label>
                      Specification / Description
                      <textarea
                        rows={2}
                        maxLength={1000}
                        className={field + ' mt-1'}
                        value={form.specification}
                        onChange={(e) => updateForm('specification', e.target.value)}
                      />
                    </label>
                    <label>
                      Display order
                      <input
                        type="number"
                        min="0"
                        step="1"
                        className={field + ' mt-1'}
                        value={form.sort_order}
                        onChange={(e) => updateForm('sort_order', e.target.value)}
                      />
                    </label>
                  </div>
                </details>
              </fieldset>
            </div>
            <footer className="shrink-0 border-t border-(--brand-line) bg-white p-3 sm:px-6">
              {error && (
                <p
                  role="alert"
                  className="mb-2 max-h-20 overflow-auto rounded-lg bg-red-50 p-2 text-sm text-red-800"
                >
                  {error}
                </p>
              )}
              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  disabled={saving}
                  className={button}
                  onClick={() => {
                    setShowForm(false);
                    setError('');
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || waitingForCode}
                  className="min-h-11 rounded-lg bg-(--brand-brown) px-3 text-sm font-semibold text-white hover:bg-(--brand-brown-dark) disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingSize ? 'Update Size' : 'Save Standard Size'}
                </button>
              </div>
            </footer>
          </form>
        </dialog>
      )}
    </div>
  );
}
