'use client';

import {
  Boxes,
  Layers,
  PackageCheck,
  PackageX,
  TriangleAlert,
  Search,
  Plus,
  ChevronDown,
  Pencil,
  Power,
  PackagePlus,
  X,
  RefreshCw,
} from 'lucide-react';
import Image from 'next/image';
import { priority, workshopOrder } from '@/lib/workshopMaterials';
import { formatLength } from '@/lib/length';
import { packages, purchaseSettings } from '@/lib/purchase';
import LengthInput from './LengthInput';
import { useCallback, useEffect, useMemo, useState } from 'react';

type Subcategory = {
  id: string;
  name: string;
  category_id: string;
  is_active: boolean;
};

type Category = {
  id: string;
  name: string;
  is_active: boolean;
  subcategories: Subcategory[];
};

type StandardSize = {
  id: string;
  subcategory_id: string;
  size_name: string;
  width: number | null;
  height: number | null;
  diameter: number | null;
  thickness_mm: number | null;
  dimension_unit: string;
  length_value?: number | null;
  length_unit?: string | null;
  specification?: string | null;
  suggested_sku?: string | null;
};

type Product = {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  category: string | null;
  category_id: string | null;
  subcategory_id: string | null;
  category_name: string | null;
  subcategory_name: string | null;
  subcategory_image_url: string | null;
  standard_material_size_id: string | null;
  standard_size_name: string | null;
  tracking_method: 'INDIVIDUAL' | 'BULK';
  unit: string;
  thickness_mm: number | null;
  width: number | null;
  height: number | null;
  diameter: number | null;
  length: number | null;
  length_unit: string | null;
  dimension_unit: string | null;
  cost_price: number;
  purchase_unit?: string | null;
  units_per_purchase?: number;
  purchase_price?: number | null;
  selling_price: number;
  reorder_level: number;
  current_stock: number;
  is_active: boolean;
};

type ProductForm = {
  sku: string;
  name: string;
  description: string;
  category_id: string;
  subcategory_id: string;
  standard_material_size_id: string;
  tracking_method: 'INDIVIDUAL' | 'BULK';
  unit: string;
  thickness_mm: string;
  width: string;
  height: string;
  diameter: string;
  length: string;
  length_unit: string;
  dimension_unit: string;
  cost_price: string;
  purchase_unit: string;
  units_per_purchase: string;
  purchase_price: string;
  selling_price: string;
  reorder_level: string;
};

const stockUnits = [
  'Bar',
  'Bag',
  'Piece',
  'Kg',
  'Litre',
  'Packet',
  'Box',
  'Sheet',
  'Cube',
  'Meter',
  'Feet',
];

function stockUnitsFor(name: string): string[] {
  const key = name.trim().toLowerCase();
  if (/\bwelding rods?\b/.test(key)) return ['Packet', 'Kg'];
  if (/\belectrodes?\b/.test(key)) return ['Piece', 'Kg'];
  if (/\b(bars?|pipes?|tubes?|channels?|beams?|steel rods?)$/.test(key)) return ['Bar', 'Piece'];
  if (/\bsheets?$/.test(key)) return ['Sheet', 'Piece'];
  if (/\b(wires?|cables?)$/.test(key)) return ['Meter', 'Feet'];
  if (/\b(paint|primer|thinner)$/.test(key)) return ['Litre'];
  if (key === 'cement') return ['Bag', 'Kg'];
  if (key === 'sand') return ['Cube', 'Bag'];
  if (key === 'metal') return ['Piece', 'Kg', 'Cube'];
  if (/\b(bolts?|nuts?|screws?)$/.test(key)) return ['Piece', 'Kg'];
  if (
    /\b(discs?|disks?|wheels?|bits?|lights?|sockets?|bricks?|brushes|accessories|grill katu)$/.test(
      key,
    )
  )
    return ['Piece'];
  return stockUnits;
}

function trackingDefaults(name: string): Pick<ProductForm, 'tracking_method' | 'unit'> {
  const units = stockUnitsFor(name);
  const unit = units === stockUnits ? 'Piece' : units[0];
  return { tracking_method: unit === 'Bar' || unit === 'Sheet' ? 'INDIVIDUAL' : 'BULK', unit };
}

const emptyForm: ProductForm = {
  sku: '',
  name: '',
  description: '',
  category_id: '',
  subcategory_id: '',
  standard_material_size_id: '',
  tracking_method: 'BULK',
  unit: 'Piece',
  thickness_mm: '',
  width: '',
  height: '',
  diameter: '',
  length: '',
  length_unit: 'Feet',
  dimension_unit: 'inch',
  cost_price: '0',
  purchase_unit: '',
  units_per_purchase: '1',
  purchase_price: '',
  selling_price: '0',
  reorder_level: '0',
};

const inputClass =
  'w-full rounded-lg border border-(--brand-line) bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-(--brand-brown) focus:ring-2 focus:ring-(--brand-sand) disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-500';

const labelClass = 'mb-1.5 block text-sm font-medium text-gray-700';

function numberValue(value: string): number | null {
  if (value.trim() === '') return null;
  return Number(value);
}

function formatPrice(value: number) {
  return `Rs. ${Number(value || 0).toLocaleString('en-LK', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function ProductsManagement({
  userRole = 'staff',
  go,
  fromScrap = false,
}: {
  userRole?: string;
  fromScrap?: boolean;
  go: (section: string, id: string) => void;
}) {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [standardSizes, setStandardSizes] = useState<StandardSize[]>([]);
  const [sizesLoading, setSizesLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [includeInactive, setIncludeInactive] = useState(fromScrap);

  const [showForm, setShowForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductForm>(emptyForm);
  const packOptions =
    form.tracking_method === 'BULK' && Object.hasOwn(packages, form.unit)
      ? packages[form.unit]
      : [];
  const purchase = purchaseSettings({
    ...form,
    units_per_purchase: Number(form.units_per_purchase),
    purchase_price: Number(form.purchase_price),
  });

  const [saving, setSaving] = useState(false);
  const [standardSizeError, setStandardSizeError] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const canManage = ['admin', 'manager'].includes(userRole);

  // Load categories and subcategories
  useEffect(() => {
    let cancelled = false;

    async function fetchCategories() {
      try {
        const response = await fetch('/api/categories');
        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.message || 'Failed to load categories');
        }

        if (!cancelled) {
          setCategories(workshopOrder<Category>(result.categories || []));
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load categories');
        }
      }
    }

    void fetchCategories();

    return () => {
      cancelled = true;
    };
  }, []);

  // Load standard sizes for the selected subcategory
  useEffect(() => {
    let cancelled = false;

    async function fetchStandardSizes() {
      if (!showForm || !form.subcategory_id) {
        setStandardSizes([]);
        return;
      }

      try {
        const params = new URLSearchParams({
          subcategory_id: form.subcategory_id,
        });

        const response = await fetch(`/api/standard-material-sizes?${params.toString()}`);

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.message || 'Failed to load standard sizes');
        }

        if (!cancelled) {
          setStandardSizes(result.sizes || []);
          setSizesLoading(false);
          setStandardSizeError('');
        }
      } catch (err) {
        if (!cancelled) {
          setStandardSizes([]);
          setSizesLoading(false);
          setStandardSizeError(
            err instanceof Error ? err.message : 'Failed to load standard sizes',
          );
        }
      }
    }

    void fetchStandardSizes();

    return () => {
      cancelled = true;
    };
  }, [showForm, form.subcategory_id]);

  // Load materials
  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const params = new URLSearchParams();

      if (includeInactive && canManage) {
        params.set('include_inactive', 'true');
      }

      const response = await fetch(`/api/products?${params.toString()}`);
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Failed to load materials');
      }

      setProducts(result.products || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }, [includeInactive, canManage]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadProducts();
    }, 0);

    return () => clearTimeout(timer);
  }, [loadProducts]);

  // Selected category's subcategories
  const availableSubcategories = useMemo(() => {
    const selected = categories.find((category) => category.id === form.category_id);

    return selected?.subcategories?.filter((subcategory) => subcategory.is_active) || [];
  }, [categories, form.category_id]);

  // Detect whether selected subcategory requires length
  const selectedSubcategoryName =
    categories
      .find((category) => category.id === form.category_id)
      ?.subcategories?.find((subcategory) => subcategory.id === form.subcategory_id)?.name || '';

  const suggestedTracking = trackingDefaults(selectedSubcategoryName);
  const showLengthField =
    /\b(bars?|pipes?|tubes?|rods?|channels?|beams?|sheets?)\b/i.test(selectedSubcategoryName) ||
    Boolean(form.length);

  const availableUnits = stockUnitsFor(selectedSubcategoryName);
  const savedUnit = editingProduct && !availableUnits.includes(form.unit);

  const [stock, setStock] = useState('all');
  const [tracking, setTracking] = useState('all');
  const matches = useMemo(() => {
    const normalize = (text: string) =>
      text.toLowerCase().replace(/[″"”]/g, '').replace(/×/g, 'x').replace(/\s+/g, '');
    const keyword = normalize(search);
    return products.filter(
      (p) =>
        (selectedCategory === 'all' ||
          (selectedCategory === 'uncategorized'
            ? !p.category_id
            : p.category_id === selectedCategory)) &&
        (tracking === 'all' || p.tracking_method === tracking) &&
        (!keyword ||
          [
            p.name,
            p.sku,
            p.category_name,
            p.category,
            p.subcategory_name,
            p.standard_size_name,
            p.description,
          ].some((v) => v && normalize(v).includes(keyword))),
    );
  }, [products, selectedCategory, tracking, search]);
  const cards = [
    { label: 'All materials', key: 'all', icon: Boxes, rows: matches },
    {
      label: 'In stock',
      key: 'In Stock',
      icon: PackageCheck,
      rows: matches.filter((p) => p.is_active && stockStatus(p).label === 'In Stock'),
    },
    {
      label: 'Low stock',
      key: 'Low Stock',
      icon: TriangleAlert,
      rows: matches.filter((p) => p.is_active && stockStatus(p).label === 'Low Stock'),
    },
    {
      label: 'Out of stock',
      key: 'Out of Stock',
      icon: PackageX,
      rows: matches.filter((p) => p.is_active && stockStatus(p).label === 'Out of Stock'),
    },
  ];
  const visible = cards.find((c) => c.key === stock)!.rows;
  const groups = new Map<string, Product[]>();
  for (const product of visible) {
    const key = product.category_name || product.category || 'Uncategorized';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(product);
  }
  const groupedProducts = [...groups].sort(
    ([a], [b]) => priority(a) - priority(b) || a.localeCompare(b),
  );
  function openAddForm() {
    setSizesLoading(false);
    setEditingProduct(null);
    setForm({
      ...emptyForm,
      category_id: categories.some((c) => c.id === selectedCategory) ? selectedCategory : '',
    });
    setStandardSizes([]);
    setStandardSizeError('');
    setError('');
    setSuccess('');
    setShowForm(true);
  }

  function openEditForm(product: Product) {
    setSizesLoading(Boolean(product.subcategory_id));
    setEditingProduct(product);

    setForm({
      sku: product.sku,
      name: product.name,
      description: product.description || '',
      category_id: product.category_id || '',
      subcategory_id: product.subcategory_id || '',
      standard_material_size_id: product.standard_material_size_id || '',
      tracking_method: product.tracking_method || 'BULK',
      unit: product.unit,
      thickness_mm: product.thickness_mm?.toString() || '',
      width: product.width?.toString() || '',
      height: product.height?.toString() || '',
      diameter: product.diameter?.toString() || '',
      length: product.length?.toString() || '',
      length_unit: product.length_unit || 'Feet',
      dimension_unit: product.dimension_unit || 'inch',
      cost_price: product.cost_price?.toString() || '0',
      purchase_unit: product.purchase_unit ?? '',
      units_per_purchase: String(product.units_per_purchase ?? 1),
      purchase_price: product.purchase_price?.toString() ?? '',
      selling_price: product.selling_price?.toString() || '0',
      reorder_level: product.reorder_level?.toString() || '0',
    });

    setStandardSizes([]);
    setStandardSizeError('');
    setError('');
    setSuccess('');
    setShowForm(true);
  }

  function updateField(field: keyof ProductForm, value: string) {
    setForm((previous) => ({
      ...previous,
      [field]: value,
      ...((field === 'tracking_method' || field === 'unit') && {
        purchase_unit: '',
        units_per_purchase: '1',
        purchase_price: '',
      }),
    }));
  }

  function handleCategoryChange(categoryId: string) {
    setSizesLoading(false);
    setStandardSizes([]);
    setStandardSizeError('');

    setForm((previous) => ({
      ...previous,
      ...newMaterialDefaults(''),
      category_id: categoryId,
      subcategory_id: '',
      standard_material_size_id: '',
      thickness_mm: '',
      width: '',
      height: '',
      diameter: '',
      length: '',
      length_unit: 'Feet',
      dimension_unit: 'inch',
    }));
  }

  function newMaterialDefaults(name: string) {
    if (editingProduct) return {};
    return {
      ...trackingDefaults(name),
      purchase_unit: '',
      units_per_purchase: '1',
      purchase_price: '',
    };
  }

  function handleSubcategoryChange(subcategoryId: string) {
    const sub = availableSubcategories.find((item) => item.id === subcategoryId);
    setSizesLoading(Boolean(subcategoryId));
    setStandardSizes([]);
    setStandardSizeError('');

    setForm((previous) => ({
      ...previous,
      ...newMaterialDefaults(sub?.name ?? ''),
      subcategory_id: subcategoryId,
      standard_material_size_id: '',
      thickness_mm: '',
      width: '',
      height: '',
      diameter: '',
      length: '',
      length_unit: 'Feet',
      dimension_unit: 'inch',
    }));
  }

  // Handle Standard Size / Custom Size selection
  function handleStandardSizeChange(sizeId: string) {
    const selectedSize = standardSizes.find((size) => size.id === sizeId);

    // Custom / Manual Size selected
    if (!sizeId) {
      updateField('standard_material_size_id', '');
      return;
    }
    if (!selectedSize) return;

    const selectedSubcategory = availableSubcategories.find(
      (subcategory) => subcategory.id === selectedSize.subcategory_id,
    );

    const subcategoryName = selectedSubcategory?.name?.trim() || '';

    const materialName = [subcategoryName, selectedSize.size_name.trim()].filter(Boolean).join(' ');

    const materialCode = selectedSize.suggested_sku?.trim() || '';

    setForm((previous) => ({
      ...previous,
      sku: materialCode,
      name: materialName,
      standard_material_size_id: selectedSize.id,
      thickness_mm: selectedSize.thickness_mm?.toString() || '',
      width: selectedSize.width?.toString() || '',
      height: selectedSize.height?.toString() || '',
      diameter: selectedSize.diameter?.toString() || '',
      length: selectedSize.length_value?.toString() || '',
      length_unit: selectedSize.length_unit || 'Feet',
      dimension_unit: selectedSize.dimension_unit || 'inch',
    }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setError('');
    setSuccess('');

    if (!form.sku.trim() || !form.name.trim() || !form.unit.trim() || !form.category_id) {
      setError('Material code, material name, category and unit are required.');
      return;
    }

    if (showLengthField && form.length.trim() !== '' && !form.length_unit) {
      setError('Please select a length unit.');
      return;
    }

    const numericFields = [
      ['Thickness', form.thickness_mm],
      ['Width', form.width],
      ['Height', form.height],
      ['Diameter', form.diameter],
      ['Length', form.length],
      ['Cost Price', form.cost_price],
      ['Selling Price', form.selling_price],
      ['Reorder Level', form.reorder_level],
    ];

    for (const [field, value] of numericFields) {
      if (value.trim() !== '') {
        const number = Number(value);

        if (!Number.isFinite(number) || number < 0) {
          setError(`${field} must be a valid non-negative number.`);
          return;
        }
      }
    }

    const selectedCategoryRecord = categories.find((category) => category.id === form.category_id);

    const selectedSubcategoryRecord = availableSubcategories.find(
      (subcategory) => subcategory.id === form.subcategory_id,
    );

    if (!selectedCategoryRecord) {
      setError('Please select a valid category.');
      return;
    }

    if (form.subcategory_id && !selectedSubcategoryRecord) {
      setError('Please select a valid subcategory.');
      return;
    }

    if (
      form.standard_material_size_id &&
      !standardSizes.some((size) => size.id === form.standard_material_size_id)
    ) {
      setError('The selected standard size is not available. Please select it again.');
      return;
    }

    if (form.purchase_unit && (!purchase || !form.purchase_price)) {
      setError('Check the quantity per package and purchase price.');
      return;
    }
    const payload = {
      sku: form.sku.trim(),
      name: form.name.trim(),
      description: form.description.trim() || null,

      category_id: form.category_id,
      subcategory_id: form.subcategory_id || null,
      standard_material_size_id: form.standard_material_size_id || null,
      tracking_method: form.tracking_method,

      category: selectedCategoryRecord.name,

      unit: form.unit.trim(),
      thickness_mm: numberValue(form.thickness_mm),
      width: numberValue(form.width),
      height: numberValue(form.height),
      diameter: numberValue(form.diameter),
      length: showLengthField ? numberValue(form.length) : null,
      length_unit: showLengthField ? form.length_unit : null,
      dimension_unit: form.dimension_unit,

      ...(purchase ?? {
        cost_price: Number(form.cost_price || 0),
        ...(editingProduct?.purchase_unit ? { purchase_unit: null } : {}),
      }),
      selling_price: Number(form.selling_price || 0),
      reorder_level: Number(form.reorder_level || 0),
    };

    setSaving(true);

    try {
      const response = await fetch('/api/products', {
        method: editingProduct ? 'PATCH' : 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(editingProduct ? { id: editingProduct.id, ...payload } : payload),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Unable to save material');
      }

      setSuccess(result.message || 'Material saved successfully.');

      setShowForm(false);
      setEditingProduct(null);
      setForm(emptyForm);
      setStandardSizes([]);

      await loadProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setSaving(false);
    }
  }

  async function toggleProductStatus(product: Product) {
    const action = product.is_active ? 'deactivate' : 'activate';

    if (!window.confirm(`Are you sure you want to ${action} this material?`)) {
      return;
    }

    setError('');
    setSuccess('');

    try {
      const response = await fetch('/api/products', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          id: product.id,
          is_active: !product.is_active,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Unable to update material');
      }

      setSuccess(result.message || 'Material status updated.');

      await loadProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    }
  }

  function productMeasurements(product: Product): [string, string][] {
    const unit = product.dimension_unit || 'inch';
    const formatDimension = (value: number) =>
      unit === 'inch' ? `${value}″` : `${value} ${unit}`;
    const dimensions: [string, string][] = [];

    if (product.diameter != null) {
      dimensions.push(['Diameter', `Ø ${formatDimension(product.diameter)}`]);
    } else {
      if (product.width != null) dimensions.push(['Width', formatDimension(product.width)]);
      if (product.height != null) dimensions.push(['Height', formatDimension(product.height)]);
    }
    if (product.thickness_mm != null) {
      dimensions.push(['Thickness', `${product.thickness_mm} mm`]);
    }
    if (product.length != null) {
      dimensions.push(['Length', formatLength(product.length, product.length_unit || 'Feet')]);
    }

    return dimensions;
  }

  function stockStatus(product: Product) {
    const stock = Number(product.current_stock || 0);
    const reorder = Number(product.reorder_level || 0);

    if (stock <= 0) {
      return {
        label: 'Out of Stock',
        className: 'bg-red-100 text-red-700',
      };
    }

    if (stock <= reorder) {
      return {
        label: 'Low Stock',
        className: 'bg-amber-100 text-amber-700',
      };
    }

    return {
      label: 'In Stock',
      className: 'bg-green-100 text-green-700',
    };
  }

  const missingSize =
    Boolean(form.standard_material_size_id) &&
    !standardSizes.some((size) => size.id === form.standard_material_size_id);
  const button =
    'inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-(--brand-line) bg-white px-3 text-sm font-medium text-(--brand-brown-dark) hover:bg-(--brand-sand) disabled:opacity-50';
  const filters =
    search ||
    selectedCategory !== 'all' ||
    tracking !== 'all' ||
    stock !== 'all' ||
    includeInactive;
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Materials</h1>
          <p className="mt-1 text-sm text-stone-600">
            Manage material codes, standard sizes and stock levels.
          </p>
        </div>
        {canManage && (
          <button
            onClick={openAddForm}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-(--brand-brown) px-4 text-sm font-semibold text-white hover:bg-(--brand-brown-dark)"
          >
            <Plus size={17} />
            Add New Material
          </button>
        )}
      </header>
      {fromScrap && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-(--brand-line) bg-white p-4 text-sm">
          <p>To reactivate a material, open Details and select Activate.</p>
          <button className={button} onClick={() => go('scrap', '')}>
            Back to Scrap Management
          </button>
        </div>
      )}
      {success && (
        <p role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-800">
          {success}
        </p>
      )}
      {error && !showForm && (
        <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {cards.map(({ key, label, icon: Icon, rows }) => (
          <button
            key={key}
            aria-pressed={stock === key}
            onClick={() => setStock(key)}
            className="flex items-center gap-3 rounded-xl border border-(--brand-line) bg-white p-3 text-left text-sm shadow-sm hover:border-(--brand-brown) aria-pressed:bg-(--brand-brown) aria-pressed:text-white sm:p-4"
          >
            <span className="rounded-xl bg-(--brand-sand) p-2 text-(--brand-brown)">
              <Icon size={19} />
            </span>
            <span>
              {label}
              <strong className="block text-2xl">{loading ? '…' : rows.length}</strong>
            </span>
          </button>
        ))}
      </div>
      <section className="space-y-3 rounded-xl border border-(--brand-line) bg-white p-4 shadow-sm">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-[1.5fr_1fr_1fr]">
          <label className="relative min-w-0 sm:col-span-2 xl:col-span-1">
            <Search size={17} className="absolute left-3 top-3 text-stone-500" />
            <input
              type="search"
              aria-label="Search materials"
              className={inputClass + ' pl-10'}
              placeholder="Search name, SKU or size…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <select
            aria-label="Category"
            className={inputClass + ' min-w-0'}
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
            <option value="uncategorized">Uncategorized</option>
          </select>
          <select
            className={inputClass}
            aria-label="Tracking method"
            value={tracking}
            onChange={(e) => setTracking(e.target.value)}
          >
            <option value="all">All tracking methods</option>
            <option value="INDIVIDUAL">Individual · Bars & pieces</option>
            <option value="BULK">Bulk · Quantity</option>
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span role="status" className="mr-auto font-semibold">
            {loading ? 'Loading…' : visible.length + ' materials'}
          </span>
          {canManage && (
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="size-4 accent-(--brand-brown)"
                checked={includeInactive}
                onChange={(e) => setIncludeInactive(e.target.checked)}
              />
              Show inactive
            </label>
          )}
          {filters && (
            <button
              className={button}
              onClick={() => {
                setSearch('');
                setTracking('all');
                setSelectedCategory('all');
                setStock('all');
                setIncludeInactive(false);
              }}
            >
              <X size={15} />
              Clear filters
            </button>
          )}
          <button disabled={loading} className={button} onClick={() => void loadProducts()}>
            <RefreshCw size={15} />
            Refresh
          </button>
        </div>
      </section>
      {!loading && !visible.length && !error && (
        <p className="rounded-xl bg-white p-8 text-center">
          No materials found. {filters ? 'Try clearing the filters.' : ''}
        </p>
      )}
      {!loading &&
        groupedProducts.map(([name, items]) => (
          <section
            key={name}
            className="overflow-hidden rounded-2xl border border-(--brand-line) bg-white shadow-sm"
          >
            <h2 className="flex items-center gap-3 bg-(--brand-sand) px-4 py-3 font-semibold">
              <Layers size={18} className="shrink-0 text-(--brand-brown)" />
              {name}
              <span className="ml-auto rounded-full bg-white px-3 py-1 text-xs">
                {items.length}
              </span>
            </h2>
            <div className="divide-y divide-(--brand-sand)">
              {items.map((p) => {
                const status = stockStatus(p);
                const measurements = productMeasurements(p);
                return (
                  <article key={p.id} className="p-4 sm:px-5">
                    <div className="flex flex-wrap items-center gap-3">
                      {p.subcategory_image_url && (
                        <Image
                          src={p.subcategory_image_url}
                          alt=""
                          width={128}
                          height={128}
                          unoptimized
                          className="size-14 shrink-0 rounded-xl border border-(--brand-line) bg-white object-contain sm:size-16"
                        />
                      )}
                      <div className="min-w-0 flex-[1_1_16rem] wrap-anywhere">
                        <h3 className="font-semibold">{p.name}</h3>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-stone-600">
                          <span className="font-mono font-semibold text-(--brand-brown)">
                            {p.sku}
                          </span>
                          {p.subcategory_name}
                          <span className="rounded-md bg-stone-100 px-2 py-1">
                            {p.tracking_method === 'INDIVIDUAL' ? 'Individual' : 'Bulk'}
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-3">
                        <strong className="tabular-nums">
                          {Number(p.current_stock || 0).toLocaleString('en-LK')} {p.unit}
                        </strong>
                        <span
                          className={
                            'rounded-full px-3 py-1 text-xs font-semibold ' +
                            (p.is_active ? status.className : 'bg-stone-100 text-stone-700')
                          }
                        >
                          {p.is_active ? status.label : 'Inactive'}
                        </span>
                      </div>
                      {canManage && (
                        <div className="flex flex-wrap gap-2">
                          {p.is_active && (
                            <button
                              className={button}
                              onClick={() => go('material-receipts', p.id)}
                            >
                              <PackagePlus size={16} />
                              Add Stock
                            </button>
                          )}
                          <button className={button} onClick={() => openEditForm(p)}>
                            <Pencil size={15} />
                            Edit
                          </button>
                        </div>
                      )}
                    </div>
                    <details className="group mt-2">
                      <summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-2 text-sm font-semibold text-(--brand-brown) hover:underline">
                        <ChevronDown size={16} className="group-open:rotate-180" />
                        Details
                      </summary>
                      <div className="mt-1 rounded-xl bg-stone-50 p-4">
                        <section className="mb-4">
                          <h4 className="text-xs font-semibold uppercase tracking-wide text-stone-600">
                            Measurements
                          </h4>
                          {measurements.length ? (
                            <dl className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                              {measurements.map(([label, value]) => (
                                <div
                                  className="rounded-lg border border-(--brand-line) bg-white px-3 py-2"
                                  key={label}
                                >
                                  <dt className="text-xs text-stone-600">{label}</dt>
                                  <dd className="mt-1 font-medium tabular-nums">{value}</dd>
                                </div>
                              ))}
                            </dl>
                          ) : (
                            <p className="mt-2 text-sm text-stone-600">No dimensions recorded</p>
                          )}
                        </section>
                        <dl className="grid gap-4 text-sm sm:grid-cols-2 xl:grid-cols-4">
                          {[
                            ['Reorder level', p.reorder_level + ' ' + p.unit],
                            ['Cost price', formatPrice(p.cost_price)],
                            ['Selling price', formatPrice(p.selling_price)],
                            ['Standard size', p.standard_size_name],
                            [
                              'Purchase unit',
                              p.purchase_unit &&
                                '1 ' +
                                  p.purchase_unit +
                                  ' = ' +
                                  p.units_per_purchase +
                                  ' ' +
                                  p.unit,
                            ],
                            ['Description', p.description],
                          ].map(
                            ([label, value]) =>
                              value && (
                                <div className="wrap-anywhere" key={label}>
                                  <dt className="text-xs text-stone-600">{label}</dt>
                                  <dd className="mt-1 font-medium">{value}</dd>
                                </div>
                              ),
                          )}
                        </dl>
                        {canManage && (
                          <button
                            className={
                              button +
                              (p.is_active
                                ? ' mt-4 text-red-700 hover:bg-red-50'
                                : ' mt-4 text-green-800 hover:bg-green-50')
                            }
                            onClick={() => toggleProductStatus(p)}
                          >
                            <Power size={15} />
                            {p.is_active ? 'Deactivate' : 'Activate'}
                          </button>
                        )}
                      </div>
                    </details>
                  </article>
                );
              })}
            </div>
          </section>
        ))}
      {/* Add / Edit Material Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl bg-white shadow-xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b bg-white px-6 py-4">
              <div>
                <h2 className="text-xl font-bold text-gray-900">
                  {editingProduct ? 'Edit Material' : 'Add New Material'}
                </h2>
                <p className="mt-1 text-xs text-gray-500">
                  Enter material details and select its category.
                </p>
              </div>

              <button
                type="button"
                onClick={() => setShowForm(false)}
                aria-label="Close"
                className="text-2xl text-gray-500 hover:text-gray-900"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6 p-4 sm:p-6">
              {/* Basic Information */}
              <div>
                <h3 className="mb-3 font-semibold text-gray-900">Basic Information</h3>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className={labelClass}>Material Name *</label>
                    <input
                      className={inputClass}
                      value={form.name}
                      onChange={(event) => updateField('name', event.target.value)}
                      placeholder="e.g. Box Bar 1 x 1"
                      required
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Material Code *</label>
                    <input
                      className={inputClass}
                      value={form.sku}
                      onChange={(event) => updateField('sku', event.target.value)}
                      placeholder="e.g. STEEL-001"
                      required
                    />
                    <p className="mt-1.5 text-xs text-gray-500">
                      Selecting a standard material size can automatically fill its material code.
                      You can still edit the code manually.
                    </p>
                  </div>

                  <div>
                    <label className={labelClass}>Category *</label>
                    <select
                      className={inputClass}
                      value={form.category_id}
                      onChange={(event) => handleCategoryChange(event.target.value)}
                      required
                    >
                      <option value="">Select Category</option>

                      {categories
                        .filter((category) => category.is_active)
                        .map((category) => (
                          <option key={category.id} value={category.id}>
                            {category.name}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <label className={labelClass}>Subcategory</label>
                    <select
                      className={inputClass}
                      value={form.subcategory_id}
                      onChange={(event) => handleSubcategoryChange(event.target.value)}
                      disabled={!form.category_id || availableSubcategories.length === 0}
                    >
                      <option value="">Select Subcategory (Optional)</option>

                      {availableSubcategories.map((subcategory) => (
                        <option key={subcategory.id} value={subcategory.id}>
                          {subcategory.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="tracking-method" className={labelClass}>
                      Tracking Method *
                    </label>
                    <select
                      id="tracking-method"
                      className={inputClass}
                      value={form.tracking_method}
                      onChange={(event) =>
                        updateField('tracking_method', event.target.value as 'INDIVIDUAL' | 'BULK')
                      }
                    >
                      <option value="INDIVIDUAL">Individual Piece Tracking</option>
                      <option value="BULK">Bulk Quantity Tracking</option>
                    </select>
                    <p className="mt-1.5 text-xs text-gray-500">
                      {form.tracking_method === 'INDIVIDUAL'
                        ? 'Track each piece and its reusable offcuts separately.'
                        : 'Track the total quantity without a separate record for each piece.'}
                    </p>
                  </div>

                  <div>
                    <label htmlFor="stock-unit" className={labelClass}>
                      Stock Unit *
                    </label>
                    <select
                      id="stock-unit"
                      className={inputClass}
                      value={form.unit}
                      disabled={Number(editingProduct?.current_stock ?? 0) !== 0}
                      onChange={(event) => updateField('unit', event.target.value)}
                    >
                      {savedUnit && <option value={form.unit}>{form.unit} (current)</option>}
                      {availableUnits.map((unit) => (
                        <option key={unit} value={unit}>
                          {unit}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1.5 text-xs text-gray-500">
                      {Number(editingProduct?.current_stock ?? 0) !== 0
                        ? 'Stock already exists. Use a new material for a different stock unit.'
                        : 'Select how this material will be counted in inventory.'}
                    </p>
                  </div>

                  {!editingProduct && selectedSubcategoryName && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-(--brand-sand) px-3 py-2 text-sm sm:col-span-2">
                      <span>
                        Suggested for {selectedSubcategoryName} ·{' '}
                        <strong>
                          {suggestedTracking.tracking_method === 'INDIVIDUAL'
                            ? 'Individual'
                            : 'Bulk'}
                          {' / '}
                          {suggestedTracking.unit}
                        </strong>
                      </span>
                      {(form.tracking_method !== suggestedTracking.tracking_method ||
                        form.unit !== suggestedTracking.unit) && (
                        <button
                          type="button"
                          className="font-semibold text-(--brand-brown-dark) underline"
                          onClick={() =>
                            setForm((previous) => ({
                              ...previous,
                              ...newMaterialDefaults(selectedSubcategoryName),
                            }))
                          }
                        >
                          Use suggestion
                        </button>
                      )}
                    </div>
                  )}
                  {packOptions.length > 0 && (
                    <div className="sm:col-span-2 grid gap-3 rounded-lg border border-(--brand-line) p-4 sm:grid-cols-3">
                      <label className={labelClass}>
                        Purchase unit
                        <select
                          className={inputClass}
                          value={form.purchase_unit}
                          onChange={(e) => updateField('purchase_unit', e.target.value)}
                        >
                          <option value="">{form.unit} (same as stock)</option>
                          {packOptions.map((u) => (
                            <option key={u}>{u}</option>
                          ))}
                        </select>
                      </label>
                      {form.purchase_unit && (
                        <>
                          <label className={labelClass}>
                            {form.unit} per {form.purchase_unit}
                            <input
                              className={inputClass}
                              type="number"
                              required
                              min={form.unit === 'Piece' ? 1 : 0.001}
                              step={form.unit === 'Piece' ? 1 : 0.001}
                              value={form.units_per_purchase}
                              onChange={(e) => updateField('units_per_purchase', e.target.value)}
                            />
                          </label>
                          <label className={labelClass}>
                            Price per {form.purchase_unit} (LKR)
                            <input
                              className={inputClass}
                              type="number"
                              required
                              min="0"
                              step="0.01"
                              value={form.purchase_price}
                              onChange={(e) => updateField('purchase_price', e.target.value)}
                            />
                          </label>
                          {purchase && form.purchase_price && (
                            <p className="sm:col-span-3 text-sm font-semibold text-(--brand-brown)">
                              1 {form.purchase_unit} = {purchase.units_per_purchase} {form.unit} ·
                              LKR {purchase.cost_price} per {form.unit}
                            </p>
                          )}
                        </>
                      )}
                    </div>
                  )}
                  <div className="sm:col-span-2">
                    <label className={labelClass}>Description</label>
                    <textarea
                      className={inputClass}
                      rows={2}
                      value={form.description}
                      onChange={(event) => updateField('description', event.target.value)}
                      placeholder="Optional material description"
                    />
                  </div>
                </div>
              </div>

              {/* Standard Material Size */}
              <div className="border-t pt-5">
                <h3 className="mb-3 font-semibold text-gray-900">Standard Material Size</h3>

                <div>
                  <label htmlFor="material-size" className={labelClass}>
                    Select Standard Size
                  </label>

                  <select
                    className={inputClass}
                    id="material-size"
                    value={form.standard_material_size_id}
                    onChange={(event) => handleStandardSizeChange(event.target.value)}
                    disabled={sizesLoading || (!form.subcategory_id && !missingSize)}
                  >
                    <option value="">
                      {form.subcategory_id ? 'Custom / Manual Size' : 'Select a subcategory first'}
                    </option>

                    {missingSize && (
                      <option disabled value={form.standard_material_size_id}>
                        {editingProduct?.standard_size_name || 'Saved size'} —{' '}
                        {sizesLoading ? 'Loading…' : 'Unavailable'}
                      </option>
                    )}
                    {standardSizes.map((size) => (
                      <option key={size.id} value={size.id}>
                        {size.size_name}
                        {size.specification ? ` - ${size.specification}` : ''}
                        {size.suggested_sku ? ` | Code: ${size.suggested_sku}` : ''}
                      </option>
                    ))}
                  </select>

                  {standardSizeError && (
                    <p className="mt-2 text-xs text-red-600">{standardSizeError}</p>
                  )}

                  {missingSize && !sizesLoading && !standardSizeError && (
                    <p
                      role="status"
                      className="mt-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-900"
                    >
                      The saved size is inactive or unavailable. Select an active size or choose
                      Custom / Manual Size to keep the current name, code and measurements.
                    </p>
                  )}
                  {!missingSize &&
                    !sizesLoading &&
                    !standardSizeError &&
                    form.subcategory_id &&
                    standardSizes.length === 0 && (
                      <p className="mt-2 text-xs text-gray-500">
                        No active standard sizes are available for this subcategory. You can enter
                        dimensions manually below.
                      </p>
                    )}

                  {form.standard_material_size_id && !missingSize && (
                    <p className="mt-2 text-xs text-green-700">
                      Standard size selected. Material name, code and dimensions are automatically
                      filled. You can still edit the material name and code.
                    </p>
                  )}
                </div>
              </div>

              {/* Dimensions */}
              <div className="border-t pt-5">
                <h3 className="mb-3 font-semibold text-gray-900">Material Dimensions</h3>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className={labelClass}>Dimension Unit</label>
                    <select
                      className={inputClass}
                      value={form.dimension_unit}
                      disabled={Boolean(form.standard_material_size_id)}
                      onChange={(event) => updateField('dimension_unit', event.target.value)}
                    >
                      <option value="inch">Inches</option>
                      <option value="mm">Millimetres</option>
                      <option value="cm">Centimetres</option>
                      <option value="feet">Feet</option>
                    </select>
                  </div>

                  <div>
                    <label className={labelClass}>Thickness (mm)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className={inputClass}
                      value={form.thickness_mm}
                      disabled={Boolean(form.standard_material_size_id)}
                      onChange={(event) => updateField('thickness_mm', event.target.value)}
                      placeholder="e.g. 1.2"
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Width</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className={inputClass}
                      value={form.width}
                      disabled={Boolean(form.standard_material_size_id)}
                      onChange={(event) => updateField('width', event.target.value)}
                      placeholder="e.g. 1"
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Height</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className={inputClass}
                      value={form.height}
                      disabled={Boolean(form.standard_material_size_id)}
                      onChange={(event) => updateField('height', event.target.value)}
                      placeholder="e.g. 1"
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Diameter (Round Pipe)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className={inputClass}
                      value={form.diameter}
                      disabled={Boolean(form.standard_material_size_id)}
                      onChange={(event) => updateField('diameter', event.target.value)}
                      placeholder="e.g. 1"
                    />
                  </div>

                  {showLengthField && (
                    <div className="sm:col-span-2">
                      <LengthInput
                        label="Standard length"
                        value={form.length}
                        unit={form.length_unit}
                        disabled={standardSizes.some(
                          (s) => s.id === form.standard_material_size_id && s.length_value != null,
                        )}
                        change={(length, length_unit) =>
                          setForm((prev) => ({ ...prev, length, length_unit }))
                        }
                      />
                    </div>
                  )}
                </div>

                <p className="mt-3 text-xs text-gray-500">
                  Width, Height and Diameter use the selected dimension unit. Thickness is always in
                  millimetres.
                  {showLengthField
                    ? ' Standard length and its unit can be entered separately.'
                    : ' Length is not required for this material.'}
                </p>
              </div>

              {/* Pricing and stock settings */}
              <div className="border-t pt-5">
                <h3 className="mb-3 font-semibold text-gray-900">Pricing & Stock Settings</h3>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className={labelClass}>Cost per {form.unit} (Rs.)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className={inputClass}
                      readOnly={!!form.purchase_unit}
                      value={form.purchase_unit ? (purchase?.cost_price ?? '') : form.cost_price}
                      onChange={(event) => updateField('cost_price', event.target.value)}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Selling Price (Rs.)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className={inputClass}
                      value={form.selling_price}
                      onChange={(event) => updateField('selling_price', event.target.value)}
                    />
                  </div>

                  <div>
                    <label className={labelClass}>Reorder Level</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      className={inputClass}
                      value={form.reorder_level}
                      onChange={(event) => updateField('reorder_level', event.target.value)}
                    />
                  </div>
                </div>
              </div>

              {error && (
                <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>
              )}

              <div className="sticky bottom-0 -mx-4 -mb-4 flex flex-wrap justify-end gap-2 border-t border-(--brand-line) bg-white p-3 sm:-mx-6 sm:-mb-6">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="rounded-lg border border-(--brand-line) px-5 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-(--brand-brown) px-5 py-2.5 text-sm font-semibold text-white hover:bg-(--brand-brown-dark) disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingProduct ? 'Update Material' : 'Save Material'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
