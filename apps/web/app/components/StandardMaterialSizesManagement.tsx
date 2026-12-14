
'use client';

import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';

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
const lengthUnits = ['mm', 'cm', 'inch', 'feet', 'm'];
const capacityUnits = ['ml', 'L', 'gallon'];

function toNumberOrNull(value: string): number | null {
    if (value.trim() === '') return null;

    const number = Number(value);

    return Number.isFinite(number) ? number : null;
}

function formatDualDimension(
    value: number | null | undefined,
    unit: string = 'mm'
): string {
    if (value === null || value === undefined) return '—';

    const unitToMm: Record<string, number> = {
        mm: 1,
        cm: 10,
        inch: 25.4,
        feet: 304.8,
        m: 1000,
    };

    const mm = value * (unitToMm[unit] ?? 1);
    const inches = mm / 25.4;

    let inchText: string;

    if (inches < 1) {
        inchText = inches.toFixed(2);
    } else {
        const rounded = Math.round(inches * 4) / 4;
        const whole = Math.floor(rounded);
        const fraction = Number((rounded - whole).toFixed(2));

        const fractions: Record<number, string> = {
            0.25: '¼',
            0.5: '½',
            0.75: '¾',
        };

        inchText = `${whole}${fractions[fraction] ?? ''}`;
    }

    return `${inchText}" (${Number(mm.toFixed(2))} mm)`;
}

export default function StandardMaterialSizesManagement({
    userRole,
}: {
    userRole: string;
}) {
    const canManage = ['admin', 'manager'].includes(userRole);

    const [categories, setCategories] = useState<Category[]>([]);
    const [sizes, setSizes] = useState<StandardSize[]>([]);

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    const [selectedCategory, setSelectedCategory] = useState('');
    const [selectedSubcategory, setSelectedSubcategory] = useState('');

    const [includeInactive, setIncludeInactive] = useState(false);
    const [search, setSearch] = useState('');

    const [showForm, setShowForm] = useState(false);
    const [editingSize, setEditingSize] =
        useState<StandardSize | null>(null);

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
                    throw new Error(
                        result.message || 'Failed to load categories.'
                    );
                }

                if (!cancelled) {
                    setCategories(result.categories ?? []);
                }
            } catch (err) {
                if (!cancelled) {
                    setError(
                        err instanceof Error
                            ? err.message
                            : 'Failed to load categories.'
                    );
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

                const response = await fetch(
                    `/api/standard-material-sizes?${params.toString()}`
                );

                const result = await response.json();

                if (!response.ok) {
                    throw new Error(
                        result.message || 'Failed to load standard sizes.'
                    );
                }

                if (!cancelled) {
                    setSizes(result.sizes ?? []);
                }
            } catch (err) {
                if (!cancelled) {
                    setError(
                        err instanceof Error
                            ? err.message
                            : 'Failed to load standard sizes.'
                    );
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

    const availableSubcategories = useMemo(() => {
        return categories
            .filter(
                (category) =>
                    !selectedCategory ||
                    category.id === selectedCategory
            )
            .flatMap((category) =>
                (category.subcategories ?? [])
                    .filter((subcategory) => subcategory.is_active)
                    .map((subcategory) => ({
                        ...subcategory,
                        category_name: category.name,
                    }))
            );
    }, [categories, selectedCategory]);

    const formSubcategories = useMemo(() => {
        return categories.flatMap((category) =>
            (category.subcategories ?? [])
                .filter((subcategory) => subcategory.is_active)
                .map((subcategory) => ({
                    ...subcategory,
                    category_name: category.name,
                }))
        );
    }, [categories]);

    const filteredSizes = useMemo(() => {
        const keyword = search.trim().toLowerCase();

        return sizes.filter((size) => {
            const subcategory = categories
                .flatMap((category) => category.subcategories ?? [])
                .find((item) => item.id === size.subcategory_id);

            const category = categories.find(
                (item) => item.id === subcategory?.category_id
            );

            if (
                selectedCategory &&
                category?.id !== selectedCategory
            ) {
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
            ]
                .join(' ')
                .toLowerCase();

            return searchable.includes(keyword);
        });
    }, [sizes, categories, selectedCategory, search]);

    const groupedSizes = useMemo<GroupedCategory[]>(() => {
        return categories
            .filter(
                (category) =>
                    !selectedCategory ||
                    category.id === selectedCategory
            )
            .map((category) => ({
                ...category,
                subcategories: (category.subcategories ?? [])
                    .filter(
                        (subcategory) =>
                            subcategory.is_active &&
                            (!selectedSubcategory ||
                                subcategory.id === selectedSubcategory)
                    )
                    .map((subcategory) => ({
                        ...subcategory,
                        category_name: category.name,
                        sizes: filteredSizes
                            .filter(
                                (size) =>
                                    size.subcategory_id === subcategory.id
                            )
                            .sort(
                                (a, b) =>
                                    a.sort_order - b.sort_order ||
                                    a.size_name.localeCompare(b.size_name)
                            ),
                    }))
                    .filter(
                        (subcategory) => subcategory.sizes.length > 0
                    ),
            }))
            .filter((category) => category.subcategories.length > 0);
    }, [
        categories,
        filteredSizes,
        selectedCategory,
        selectedSubcategory,
    ]);

    function updateForm(
        field: keyof SizeForm,
        value: string
    ) {
        setForm((previous) => ({
            ...previous,
            [field]: value,
        }));
    }

    function openAddForm() {
        setEditingSize(null);

        setForm({
            ...emptyForm,
            subcategory_id: selectedSubcategory,
        });

        setError('');
        setSuccess('');
        setShowForm(true);
    }

    function openEditForm(size: StandardSize) {
        setEditingSize(size);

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
            cross_sectional_area_mm2:
                size.cross_sectional_area_mm2?.toString() ?? '',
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

        if (!canManage) return;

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

        if (form.suggested_sku.trim().length > 100) {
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
                setError(
                    'Please enter valid non-negative measurement values.'
                );
                return;
            }
        }

        if (
            form.core_count.trim() !== '' &&
            !Number.isInteger(Number(form.core_count))
        ) {
            setError('Core count must be a whole number.');
            return;
        }

        if (
            form.sort_order.trim() !== '' &&
            !Number.isInteger(Number(form.sort_order))
        ) {
            setError('Sort order must be a whole number.');
            return;
        }

        const payload = {
            subcategory_id: form.subcategory_id,
            size_name: form.size_name.trim(),
            suggested_sku: form.suggested_sku.trim() || null,

            width: toNumberOrNull(form.width),
            height: toNumberOrNull(form.height),
            diameter: toNumberOrNull(form.diameter),
            thickness_mm: toNumberOrNull(form.thickness_mm),
            dimension_unit: form.dimension_unit,

            length_value: toNumberOrNull(form.length_value),
            length_unit: form.length_unit,

            cross_sectional_area_mm2:
                toNumberOrNull(form.cross_sectional_area_mm2),

            core_count: toNumberOrNull(form.core_count),

            capacity_value: toNumberOrNull(form.capacity_value),
            capacity_unit: form.capacity_value.trim()
                ? form.capacity_unit
                : null,

            specification: form.specification.trim() || null,

            sort_order: Number(form.sort_order || 0),
        };

        setSaving(true);

        try {
            const response = await fetch(
                '/api/standard-material-sizes',
                {
                    method: editingSize ? 'PATCH' : 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify(
                        editingSize
                            ? { ...payload, id: editingSize.id }
                            : payload
                    ),
                }
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.message || 'Failed to save standard size.'
                );
            }

            setSuccess(
                editingSize
                    ? 'Standard size updated successfully.'
                    : 'Standard size created successfully.'
            );

            setShowForm(false);
            setEditingSize(null);
            setForm(emptyForm);

            setLoading(true);
            setRefreshKey((previous) => previous + 1);
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Something went wrong.'
            );
        } finally {
            setSaving(false);
        }
    }

    async function toggleStatus(size: StandardSize) {
        if (!canManage) return;

        const action = size.is_active ? 'deactivate' : 'activate';

        if (
            !window.confirm(
                `Are you sure you want to ${action} "${size.size_name}"?`
            )
        ) {
            return;
        }

        setError('');
        setSuccess('');

        try {
            const response = await fetch(
                '/api/standard-material-sizes',
                {
                    method: 'PATCH',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        id: size.id,
                        is_active: !size.is_active,
                    }),
                }
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.message || 'Failed to update status.'
                );
            }

            setSuccess(
                `Standard size ${action}d successfully.`
            );

            setLoading(true);
            setRefreshKey((previous) => previous + 1);
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Failed to update status.'
            );
        }
    }

    return (
        <div className="space-y-6">

            {/* Header */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
                        Standard Material Sizes
                    </h1>

                    <p className="mt-1 text-sm text-gray-500">
                        Manage standard sizes, dimensions and specifications
                        for materials.
                    </p>
                </div>

                {canManage && (
                    <button
                        type="button"
                        onClick={openAddForm}
                        className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                    >
                        + Add Standard Size
                    </button>
                )}
            </div>

            {/* Messages */}
            {error && !showForm && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    {error}
                </div>
            )}

            {success && (
                <div className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
                    {success}
                </div>
            )}

            {/* Filters */}
            <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm dark:border-[#303030] dark:bg-[#101010]">
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">

                    <div>
                        <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                            Category
                        </label>

                        <select
                            value={selectedCategory}
                            onChange={(event) => {
                                setSelectedCategory(event.target.value);
                                setSelectedSubcategory('');
                            }}
                            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 dark:border-[#383838] dark:bg-[#1b1b1b] dark:text-white"
                        >
                            <option value="">All Categories</option>

                            {categories
                                .filter((category) => category.is_active)
                                .map((category) => (
                                    <option
                                        key={category.id}
                                        value={category.id}
                                    >
                                        {category.name}
                                    </option>
                                ))}
                        </select>
                    </div>

                    <div>
                        <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                            Subcategory
                        </label>

                        <select
                            value={selectedSubcategory}
                            onChange={(event) =>
                                setSelectedSubcategory(event.target.value)
                            }
                            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 dark:border-[#383838] dark:bg-[#1b1b1b] dark:text-white"
                        >
                            <option value="">All Subcategories</option>

                            {availableSubcategories.map((subcategory) => (
                                <option
                                    key={subcategory.id}
                                    value={subcategory.id}
                                >
                                    {subcategory.name}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                            Search
                        </label>

                        <input
                            type="text"
                            value={search}
                            onChange={(event) =>
                                setSearch(event.target.value)
                            }
                            placeholder="Search sizes, codes or specifications..."
                            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 dark:border-[#383838] dark:bg-[#1b1b1b] dark:text-white"
                        />
                    </div>
                </div>

                {canManage && (
                    <div className="mt-4">
                        <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-600 dark:text-gray-300">
                            <input
                                type="checkbox"
                                checked={includeInactive}
                                onChange={(event) => {
                                    setLoading(true);
                                    setIncludeInactive(event.target.checked);
                                }}
                                className="h-4 w-4 rounded border-gray-300"
                            />
                            Show inactive sizes
                        </label>
                    </div>
                )}
            </div>

            {/* Category-wise Tile Design */}
            <div className="space-y-5">

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                            Material Standard Sizes
                        </h2>

                        <p className="text-sm text-gray-500">
                            {filteredSizes.length} standard size(s) found
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={() => {
                            setLoading(true);
                            setError('');
                            setRefreshKey((previous) => previous + 1);
                        }}
                        className="rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 dark:border-[#383838] dark:bg-[#1b1b1b] dark:text-gray-300 dark:hover:bg-[#252525]"
                    >
                        ↻ Refresh
                    </button>
                </div>

                {loading ? (
                    <div className="rounded-xl border border-gray-200 bg-white p-12 text-center dark:border-[#303030] dark:bg-[#101010]">
                        <p className="text-sm text-gray-500">
                            Loading standard sizes...
                        </p>
                    </div>
                ) : groupedSizes.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-gray-300 bg-white p-12 text-center dark:border-[#383838] dark:bg-[#101010]">
                        <div className="mb-3 text-4xl">📦</div>

                        <h3 className="font-semibold text-gray-800 dark:text-white">
                            No standard sizes found
                        </h3>

                        <p className="mt-1 text-sm text-gray-500">
                            Try changing your filters or add a new standard size.
                        </p>
                    </div>
                ) : (
                    groupedSizes.map((category) => {
                        const categorySizeCount =
                            category.subcategories.reduce(
                                (total, subcategory) =>
                                    total + subcategory.sizes.length,
                                0
                            );

                        return (
                            <section
                                key={category.id}
                                className="overflow-hidden rounded-xl border border-gray-200 bg-white dark:border-[#303030] dark:bg-[#101010]"
                            >
                                {/* Category Header */}
                                <div className="flex flex-col gap-2 border-b border-gray-200 bg-gray-50 px-4 py-3 dark:border-[#303030] dark:bg-[#1b1b1b] sm:flex-row sm:items-center sm:justify-between">
                                    <div className="flex items-center gap-3">
                                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-100 text-lg dark:bg-blue-950">
                                            📁
                                        </div>

                                        <div>
                                            <h3 className="font-bold text-gray-900 dark:text-white">
                                                {category.name}
                                            </h3>

                                            <p className="text-xs text-gray-500">
                                                {category.subcategories.length} subcategory(s)
                                            </p>
                                        </div>
                                    </div>

                                    <span className="w-fit rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                                        {categorySizeCount} sizes
                                    </span>
                                </div>

                                {/* Subcategory Groups */}
                                <div className="space-y-5 p-3 sm:p-4">
                                    {category.subcategories.map(
                                        (subcategory) => (
                                            <div key={subcategory.id}>

                                                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 pb-2 dark:border-[#383838]">
                                                    <h4 className="text-sm font-semibold text-gray-800 dark:text-white">
                                                        <span className="mr-2 text-blue-500">
                                                            ▸
                                                        </span>
                                                        {subcategory.name}
                                                    </h4>

                                                    <span className="text-xs text-gray-500">
                                                        {subcategory.sizes.length} item(s)
                                                    </span>
                                                </div>

                                                {/* Size Tiles */}
                                                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                                                    {subcategory.sizes.map(
                                                        (size) => (
                                                            <div
                                                                key={size.id}
                                                                className="rounded-lg border border-gray-200 bg-white p-3 transition-colors hover:border-gray-400 dark:border-[#383838] dark:bg-[#101010] dark:hover:border-[#555]"
                                                            >
                                                                {/* Tile Header */}
                                                                <div className="flex items-start justify-between gap-2">
                                                                    <div className="min-w-0">
                                                                        <h5 className="break-words text-sm font-semibold text-gray-900 dark:text-white">
                                                                            {size.size_name}
                                                                        </h5>

                                                                        <p className="mt-1 text-xs text-gray-500">
                                                                            {subcategory.name}
                                                                        </p>

                                                                        {size.suggested_sku && (
                                                                            <p className="mt-1 text-xs font-semibold text-blue-600 dark:text-blue-400">
                                                                                Material Code: {size.suggested_sku}
                                                                            </p>
                                                                        )}
                                                                    </div>

                                                                    <span
                                                                        className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold ${
                                                                            size.is_active
                                                                                ? 'bg-green-100 text-green-700 dark:bg-green-950 dark:text-green-400'
                                                                                : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400'
                                                                        }`}
                                                                    >
                                                                        {size.is_active
                                                                            ? 'Active'
                                                                            : 'Inactive'}
                                                                    </span>
                                                                </div>

                                                                {/* Measurements */}
                                                                {(size.diameter !== null ||
                                                                    size.width !== null ||
                                                                    size.height !== null ||
                                                                    size.thickness_mm !== null ||
                                                                    size.length_value !== null ||
                                                                    size.core_count !== null ||
                                                                    size.cross_sectional_area_mm2 !== null ||
                                                                    size.capacity_value !== null) && (
                                                                    <div className="mt-3 space-y-2 rounded-md bg-gray-50 p-3 dark:bg-[#1e1e1e]">

                                                                        {size.diameter !== null && (
                                                                            <div className="flex justify-between gap-2 text-xs">
                                                                                <span className="text-gray-500 dark:text-gray-400">
                                                                                    Diameter
                                                                                </span>

                                                                                <span className="text-right font-medium text-gray-800 dark:text-gray-200">
                                                                                    {formatDualDimension(
                                                                                        size.diameter,
                                                                                        size.dimension_unit
                                                                                    )}
                                                                                </span>
                                                                            </div>
                                                                        )}

                                                                        {size.width !== null && (
                                                                            <div className="flex justify-between gap-2 text-xs">
                                                                                <span className="text-gray-500 dark:text-gray-400">
                                                                                    Width
                                                                                </span>

                                                                                <span className="text-right font-medium text-gray-800 dark:text-gray-200">
                                                                                    {formatDualDimension(
                                                                                        size.width,
                                                                                        size.dimension_unit
                                                                                    )}
                                                                                </span>
                                                                            </div>
                                                                        )}

                                                                        {size.height !== null && (
                                                                            <div className="flex justify-between gap-2 text-xs">
                                                                                <span className="text-gray-500 dark:text-gray-400">
                                                                                    Height
                                                                                </span>

                                                                                <span className="text-right font-medium text-gray-800 dark:text-gray-200">
                                                                                    {formatDualDimension(
                                                                                        size.height,
                                                                                        size.dimension_unit
                                                                                    )}
                                                                                </span>
                                                                            </div>
                                                                        )}

                                                                        {size.thickness_mm !== null && (
                                                                            <div className="flex justify-between gap-2 text-xs">
                                                                                <span className="text-gray-500 dark:text-gray-400">
                                                                                    Thickness
                                                                                </span>

                                                                                <span className="text-right font-medium text-gray-800 dark:text-gray-200">
                                                                                    {formatDualDimension(
                                                                                        size.thickness_mm,
                                                                                        'mm'
                                                                                    )}
                                                                                </span>
                                                                            </div>
                                                                        )}

                                                                        {size.length_value !== null && (
                                                                            <div className="flex justify-between gap-2 text-xs">
                                                                                <span className="text-gray-500 dark:text-gray-400">
                                                                                    Length
                                                                                </span>

                                                                                <span className="text-right font-medium text-gray-800 dark:text-gray-200">
                                                                                    {formatDualDimension(
                                                                                        size.length_value,
                                                                                        size.length_unit
                                                                                    )}
                                                                                </span>
                                                                            </div>
                                                                        )}

                                                                        {size.core_count !== null && (
                                                                            <div className="flex justify-between gap-2 text-xs">
                                                                                <span className="text-gray-500 dark:text-gray-400">
                                                                                    Core Count
                                                                                </span>

                                                                                <span className="font-medium text-gray-800 dark:text-gray-200">
                                                                                    {size.core_count}
                                                                                </span>
                                                                            </div>
                                                                        )}

                                                                        {size.cross_sectional_area_mm2 !== null && (
                                                                            <div className="flex justify-between gap-2 text-xs">
                                                                                <span className="text-gray-500 dark:text-gray-400">
                                                                                    Area
                                                                                </span>

                                                                                <span className="font-medium text-gray-800 dark:text-gray-200">
                                                                                    {size.cross_sectional_area_mm2} mm²
                                                                                </span>
                                                                            </div>
                                                                        )}

                                                                        {size.capacity_value !== null && (
                                                                            <div className="flex justify-between gap-2 text-xs">
                                                                                <span className="text-gray-500 dark:text-gray-400">
                                                                                    Capacity
                                                                                </span>

                                                                                <span className="font-medium text-gray-800 dark:text-gray-200">
                                                                                    {size.capacity_value} {size.capacity_unit}
                                                                                </span>
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                )}

                                                                {/* Specification */}
                                                                {size.specification && (
                                                                    <div className="mt-3">
                                                                        <p className="text-[10px] font-semibold uppercase text-gray-500">
                                                                            Specification
                                                                        </p>

                                                                        <p className="mt-1 break-words text-xs text-gray-800 dark:text-gray-200">
                                                                            {size.specification}
                                                                        </p>
                                                                    </div>
                                                                )}

                                                                {/* Actions */}
                                                                {canManage && (
                                                                    <div className="mt-3 flex justify-end gap-3 border-t border-gray-200 pt-3 dark:border-[#383838]">
                                                                        <button
                                                                            type="button"
                                                                            onClick={() =>
                                                                                openEditForm(size)
                                                                            }
                                                                            className="text-xs font-semibold text-blue-500 hover:text-blue-700"
                                                                        >
                                                                            Edit
                                                                        </button>

                                                                        <button
                                                                            type="button"
                                                                            onClick={() =>
                                                                                toggleStatus(size)
                                                                            }
                                                                            className={`text-xs font-semibold ${
                                                                                size.is_active
                                                                                    ? 'text-red-500 hover:text-red-700'
                                                                                    : 'text-green-500 hover:text-green-700'
                                                                            }`}
                                                                        >
                                                                            {size.is_active
                                                                                ? 'Deactivate'
                                                                                : 'Activate'}
                                                                        </button>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        )
                                                    )}
                                                </div>
                                            </div>
                                        )
                                    )}
                                </div>
                            </section>
                        );
                    })
                )}
            </div>

            {/* Add / Edit Form */}
            {showForm && (
                <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4">
                    <div className="my-8 w-full max-w-4xl rounded-xl bg-white shadow-xl dark:bg-[#171717]">

                        {/* Modal Header */}
                        <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4 dark:border-[#383838]">
                            <div>
                                <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                                    {editingSize
                                        ? 'Edit Standard Size'
                                        : 'Add Standard Size'}
                                </h2>

                                <p className="mt-1 text-sm text-gray-500">
                                    Enter the measurements relevant to this
                                    material. Unused fields can remain empty.
                                </p>
                            </div>

                            <button
                                type="button"
                                onClick={() => {
                                    setShowForm(false);
                                    setError('');
                                }}
                                className="rounded-lg px-3 py-2 text-xl text-gray-500 hover:bg-gray-100 dark:hover:bg-[#303030]"
                            >
                                ×
                            </button>
                        </div>

                        <form onSubmit={handleSubmit}>
                            <div className="space-y-6 p-6">

                                {error && (
                                    <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                                        {error}
                                    </div>
                                )}

                                {/* Basic Details */}
                                <section>
                                    <h3 className="mb-4 text-sm font-semibold uppercase tracking-wide text-gray-700 dark:text-gray-300">
                                        Basic Details
                                    </h3>

                                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                        <div>
                                            <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                                                Subcategory *
                                            </label>

                                            <select
                                                required
                                                value={form.subcategory_id}
                                                onChange={(event) =>
                                                    updateForm(
                                                        'subcategory_id',
                                                        event.target.value
                                                    )
                                                }
                                                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 dark:border-[#383838] dark:bg-[#1b1b1b] dark:text-white"
                                            >
                                                <option value="">
                                                    Select Subcategory
                                                </option>

                                                {formSubcategories.map(
                                                    (subcategory) => (
                                                        <option
                                                            key={subcategory.id}
                                                            value={subcategory.id}
                                                        >
                                                            {subcategory.category_name}
                                                            {' — '}
                                                            {subcategory.name}
                                                        </option>
                                                    )
                                                )}
                                            </select>
                                        </div>

                                        <div>
                                            <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                                                Size Name *
                                            </label>

                                            <input
                                                required
                                                type="text"
                                                maxLength={150}
                                                value={form.size_name}
                                                onChange={(event) =>
                                                    updateForm(
                                                        'size_name',
                                                        event.target.value
                                                    )
                                                }
                                                placeholder="e.g. 1 x 1 inch - 1.6mm"
                                                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 dark:border-[#383838] dark:bg-[#1b1b1b] dark:text-white"
                                            />
                                        </div>

                                        {/* Suggested Material Code */}
                                        <div className="md:col-span-2">
                                            <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                                                Suggested Material Code (SKU)
                                            </label>

                                            <input
                                                type="text"
                                                maxLength={100}
                                                value={form.suggested_sku}
                                                onChange={(event) =>
                                                    updateForm(
                                                        'suggested_sku',
                                                        event.target.value.toUpperCase()
                                                    )
                                                }
                                                placeholder="e.g. STEEL-BOX-1X1-1.6"
                                                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 dark:border-[#383838] dark:bg-[#1b1b1b] dark:text-white"
                                            />

                                            <p className="mt-1 text-xs text-gray-500">
                                                This code will be suggested automatically when this standard size is selected while adding a material. You can leave it empty.
                                            </p>
                                        </div>
                                    </div>
                                </section>

                                {/* Dimensions */}
                                <section className="rounded-lg border border-gray-200 p-4 dark:border-[#383838]">
                                    <h3 className="mb-1 text-sm font-semibold text-gray-800 dark:text-white">
                                        Dimensions
                                    </h3>

                                    <p className="mb-4 text-xs text-gray-500">
                                        Width, height and diameter use the
                                        selected unit. Thickness is stored in mm.
                                    </p>

                                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                        <div>
                                            <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                                                Dimension Unit
                                            </label>

                                            <select
                                                value={form.dimension_unit}
                                                onChange={(event) =>
                                                    updateForm(
                                                        'dimension_unit',
                                                        event.target.value
                                                    )
                                                }
                                                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 dark:border-[#383838] dark:bg-[#1b1b1b] dark:text-white"
                                            >
                                                {dimensionUnits.map((unit) => (
                                                    <option
                                                        key={unit}
                                                        value={unit}
                                                    >
                                                        {unit}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>

                                        {(
                                            [
                                                ['width', 'Width'],
                                                ['height', 'Height'],
                                                ['diameter', 'Diameter'],
                                                ['thickness_mm', 'Thickness (mm)'],
                                            ] as const
                                        ).map(([field, label]) => (
                                            <div key={field}>
                                                <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                                                    {label}
                                                </label>

                                                <input
                                                    type="number"
                                                    min="0"
                                                    step="any"
                                                    value={form[field]}
                                                    onChange={(event) =>
                                                        updateForm(
                                                            field,
                                                            event.target.value
                                                        )
                                                    }
                                                    placeholder="Optional"
                                                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 dark:border-[#383838] dark:bg-[#1b1b1b] dark:text-white"
                                                />
                                            </div>
                                        ))}
                                    </div>
                                </section>

                                {/* Length */}
                                <section className="rounded-lg border border-gray-200 p-4 dark:border-[#383838]">
                                    <h3 className="mb-4 text-sm font-semibold text-gray-800 dark:text-white">
                                        Length
                                    </h3>

                                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                        <div>
                                            <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                                                Length Value
                                            </label>

                                            <input
                                                type="number"
                                                min="0"
                                                step="any"
                                                value={form.length_value}
                                                onChange={(event) =>
                                                    updateForm(
                                                        'length_value',
                                                        event.target.value
                                                    )
                                                }
                                                placeholder="e.g. 20"
                                                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 dark:border-[#383838] dark:bg-[#1b1b1b] dark:text-white"
                                            />
                                        </div>

                                        <div>
                                            <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                                                Length Unit
                                            </label>

                                            <select
                                                value={form.length_unit}
                                                onChange={(event) =>
                                                    updateForm(
                                                        'length_unit',
                                                        event.target.value
                                                    )
                                                }
                                                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 dark:border-[#383838] dark:bg-[#1b1b1b] dark:text-white"
                                            >
                                                {lengthUnits.map((unit) => (
                                                    <option
                                                        key={unit}
                                                        value={unit}
                                                    >
                                                        {unit}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>
                                </section>

                                {/* Additional Measurements */}
                                <section className="rounded-lg border border-gray-200 p-4 dark:border-[#383838]">
                                    <h3 className="mb-1 text-sm font-semibold text-gray-800 dark:text-white">
                                        Additional Measurements
                                    </h3>

                                    <p className="mb-4 text-xs text-gray-500">
                                        Useful for electrical wires, cables
                                        and materials with capacity ratings.
                                    </p>

                                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                                        <div>
                                            <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                                                Cross-sectional Area (mm²)
                                            </label>

                                            <input
                                                type="number"
                                                min="0"
                                                step="any"
                                                value={form.cross_sectional_area_mm2}
                                                onChange={(event) =>
                                                    updateForm(
                                                        'cross_sectional_area_mm2',
                                                        event.target.value
                                                    )
                                                }
                                                placeholder="e.g. 2.5"
                                                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 dark:border-[#383838] dark:bg-[#1b1b1b] dark:text-white"
                                            />
                                        </div>

                                        <div>
                                            <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                                                Core Count
                                            </label>

                                            <input
                                                type="number"
                                                min="0"
                                                step="1"
                                                value={form.core_count}
                                                onChange={(event) =>
                                                    updateForm(
                                                        'core_count',
                                                        event.target.value
                                                    )
                                                }
                                                placeholder="e.g. 3"
                                                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 dark:border-[#383838] dark:bg-[#1b1b1b] dark:text-white"
                                            />
                                        </div>

                                        <div>
                                            <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                                                Capacity Value
                                            </label>

                                            <input
                                                type="number"
                                                min="0"
                                                step="any"
                                                value={form.capacity_value}
                                                onChange={(event) =>
                                                    updateForm(
                                                        'capacity_value',
                                                        event.target.value
                                                    )
                                                }
                                                placeholder="e.g. 4"
                                                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 dark:border-[#383838] dark:bg-[#1b1b1b] dark:text-white"
                                            />
                                        </div>

                                        <div>
                                            <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                                                Capacity Unit
                                            </label>

                                            <select
                                                value={form.capacity_unit}
                                                onChange={(event) =>
                                                    updateForm(
                                                        'capacity_unit',
                                                        event.target.value
                                                    )
                                                }
                                                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 dark:border-[#383838] dark:bg-[#1b1b1b] dark:text-white"
                                            >
                                                {capacityUnits.map((unit) => (
                                                    <option
                                                        key={unit}
                                                        value={unit}
                                                    >
                                                        {unit}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>
                                </section>

                                {/* Specification */}
                                <section>
                                    <label className="mb-1.5 block text-sm font-semibold text-gray-700 dark:text-gray-300">
                                        Specification / Description
                                    </label>

                                    <textarea
                                        rows={3}
                                        maxLength={1000}
                                        value={form.specification}
                                        onChange={(event) =>
                                            updateForm(
                                                'specification',
                                                event.target.value
                                            )
                                        }
                                        placeholder="Additional details, grade, material type or manufacturer specification..."
                                        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 dark:border-[#383838] dark:bg-[#1b1b1b] dark:text-white"
                                    />

                                    <p className="mt-1 text-right text-xs text-gray-400">
                                        {form.specification.length}/1000
                                    </p>
                                </section>

                                {/* Display Order */}
                                <section>
                                    <div className="max-w-xs">
                                        <label className="mb-1.5 block text-sm font-medium text-gray-700 dark:text-gray-300">
                                            Display Order
                                        </label>

                                        <input
                                            type="number"
                                            min="0"
                                            step="1"
                                            value={form.sort_order}
                                            onChange={(event) =>
                                                updateForm(
                                                    'sort_order',
                                                    event.target.value
                                                )
                                            }
                                            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 dark:border-[#383838] dark:bg-[#1b1b1b] dark:text-white"
                                        />
                                    </div>
                                </section>
                            </div>

                            {/* Form Actions */}
                            <div className="flex flex-col-reverse gap-3 border-t border-gray-200 px-6 py-4 dark:border-[#383838] sm:flex-row sm:justify-end">
                                <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => {
                                        setShowForm(false);
                                        setError('');
                                    }}
                                    className="rounded-lg border border-gray-300 px-5 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 dark:border-[#383838] dark:text-gray-300 dark:hover:bg-[#252525]"
                                >
                                    Cancel
                                </button>

                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    {saving
                                        ? 'Saving...'
                                        : editingSize
                                            ? 'Update Size'
                                            : 'Save Standard Size'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
