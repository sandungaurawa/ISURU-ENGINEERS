
'use client';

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
    selling_price: string;
    reorder_level: string;
};

const stockUnits = [
    'Bar',
    'Bag',
    'Piece',
    'Kg',
    'Packet',
    'Box',
    'Sheet',
    'Cube',
    'Meter',
    'Feet',
];

const lengthUnits = ['Feet', 'Meter'];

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
    selling_price: '0',
    reorder_level: '0',
};

const inputClass =
    'w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-500';

const labelClass =
    'mb-1.5 block text-sm font-medium text-gray-700';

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
}: {
    userRole?: string;
}) {
    const [products, setProducts] = useState<Product[]>([]);
    const [categories, setCategories] = useState<Category[]>([]);
    const [standardSizes, setStandardSizes] = useState<StandardSize[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('all');
    const [includeInactive, setIncludeInactive] = useState(false);

    const [showForm, setShowForm] = useState(false);
    const [editingProduct, setEditingProduct] = useState<Product | null>(null);
    const [form, setForm] = useState<ProductForm>(emptyForm);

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
                    throw new Error(
                        result.message || 'Failed to load categories'
                    );
                }

                if (!cancelled) {
                    setCategories(result.categories || []);
                }
            } catch (err) {
                if (!cancelled) {
                    setError(
                        err instanceof Error
                            ? err.message
                            : 'Failed to load categories'
                    );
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

                const response = await fetch(
                    `/api/standard-material-sizes?${params.toString()}`
                );

                const result = await response.json();

                if (!response.ok) {
                    throw new Error(
                        result.message || 'Failed to load standard sizes'
                    );
                }

                if (!cancelled) {
                    setStandardSizes(result.sizes || []);
                    setStandardSizeError('');
                }
            } catch (err) {
                if (!cancelled) {
                    setStandardSizes([]);
                    setStandardSizeError(
                        err instanceof Error
                            ? err.message
                            : 'Failed to load standard sizes'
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

            if (search.trim()) {
                params.set('search', search.trim());
            }

            if (includeInactive && canManage) {
                params.set('include_inactive', 'true');
            }

            const response = await fetch(
                `/api/products?${params.toString()}`
            );
            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.message || 'Failed to load materials'
                );
            }

            setProducts(result.products || []);
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Something went wrong'
            );
        } finally {
            setLoading(false);
        }
    }, [search, includeInactive, canManage]);

    useEffect(() => {
        const timer = setTimeout(() => {
            void loadProducts();
        }, 300);

        return () => clearTimeout(timer);
    }, [loadProducts]);

    // Selected category's subcategories
    const availableSubcategories = useMemo(() => {
        const selected = categories.find(
            (category) => category.id === form.category_id
        );

        return selected?.subcategories?.filter(
            (subcategory) => subcategory.is_active
        ) || [];
    }, [categories, form.category_id]);

    // Detect whether selected subcategory requires length
    const selectedSubcategoryName =
        categories
            .find((category) => category.id === form.category_id)
            ?.subcategories?.find(
                (subcategory) => subcategory.id === form.subcategory_id
            )?.name || '';

    const showLengthField =
        /\b(bars?|pipes?|tubes?|rods?)\b/i.test(
            selectedSubcategoryName
        );

    // Filter materials by selected category
    const filteredProducts = useMemo(() => {
        if (selectedCategory === 'all') return products;

        if (selectedCategory === 'uncategorized') {
            return products.filter(
                (product) => !product.category_id
            );
        }

        return products.filter(
            (product) => product.category_id === selectedCategory
        );
    }, [products, selectedCategory]);

    // Group materials by category
    const groupedProducts = useMemo(() => {
        const groups: Record<string, Product[]> = {};

        filteredProducts.forEach((product) => {
            const categoryName =
                product.category_name ||
                product.category ||
                'Uncategorized';

            if (!groups[categoryName]) {
                groups[categoryName] = [];
            }

            groups[categoryName].push(product);
        });

        return Object.entries(groups).sort(([a], [b]) =>
            a.localeCompare(b)
        );
    }, [filteredProducts]);

    const activeCount = products.filter(
        (product) => product.is_active
    ).length;

    const lowStockCount = products.filter(
        (product) =>
            product.is_active &&
            Number(product.current_stock) > 0 &&
            Number(product.current_stock) <= Number(product.reorder_level)
    ).length;

    const outOfStockCount = products.filter(
        (product) =>
            product.is_active &&
            Number(product.current_stock) <= 0
    ).length;

    function openAddForm() {
        setEditingProduct(null);
        setForm(emptyForm);
        setStandardSizes([]);
        setStandardSizeError('');
        setError('');
        setSuccess('');
        setShowForm(true);
    }

    function openEditForm(product: Product) {
        setEditingProduct(product);

        setForm({
            sku: product.sku,
            name: product.name,
            description: product.description || '',
            category_id: product.category_id || '',
            subcategory_id: product.subcategory_id || '',
            standard_material_size_id:
                product.standard_material_size_id || '',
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
        }));
    }

    function handleCategoryChange(categoryId: string) {
        setStandardSizes([]);
        setStandardSizeError('');

        setForm((previous) => ({
            ...previous,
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

    function handleSubcategoryChange(subcategoryId: string) {
        setStandardSizes([]);
        setStandardSizeError('');

        setForm((previous) => ({
            ...previous,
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
        const selectedSize = standardSizes.find(
            (size) => size.id === sizeId
        );

        // Custom / Manual Size selected
        if (!selectedSize) {
            setForm((previous) => ({
                ...previous,
                sku: '',
                name: '',
                standard_material_size_id: '',
                thickness_mm: '',
                width: '',
                height: '',
                diameter: '',
                length: '',
                length_unit: 'Feet',
                dimension_unit: 'inch',
            }));

            return;
        }

        const selectedSubcategory = availableSubcategories.find(
            (subcategory) =>
                subcategory.id === selectedSize.subcategory_id
        );

        const subcategoryName = selectedSubcategory?.name?.trim() || '';

        const materialName = [
            subcategoryName,
            selectedSize.size_name.trim(),
        ]
            .filter(Boolean)
            .join(' ');

        const materialCode = selectedSize.suggested_sku?.trim() || '';

        setForm((previous) => ({
            ...previous,
            sku: materialCode,
            name: materialName,
            standard_material_size_id: selectedSize.id,
            thickness_mm:
                selectedSize.thickness_mm?.toString() || '',
            width: selectedSize.width?.toString() || '',
            height: selectedSize.height?.toString() || '',
            diameter: selectedSize.diameter?.toString() || '',
            length: selectedSize.length_value?.toString() || '',
            length_unit: selectedSize.length_unit || 'Feet',
            dimension_unit: selectedSize.dimension_unit || 'inch',
        }));
    }

    async function handleSubmit(
        event: React.FormEvent<HTMLFormElement>
    ) {
        event.preventDefault();

        setError('');
        setSuccess('');

        if (
            !form.sku.trim() ||
            !form.name.trim() ||
            !form.unit.trim() ||
            !form.category_id
        ) {
            setError(
                'Material code, material name, category and unit are required.'
            );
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
                    setError(
                        `${field} must be a valid non-negative number.`
                    );
                    return;
                }
            }
        }

        const selectedCategoryRecord = categories.find(
            (category) => category.id === form.category_id
        );

        const selectedSubcategoryRecord = availableSubcategories.find(
            (subcategory) => subcategory.id === form.subcategory_id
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
            !standardSizes.some(
                (size) => size.id === form.standard_material_size_id
            )
        ) {
            setError(
                'The selected standard size is not available. Please select it again.'
            );
            return;
        }

        const payload = {
            sku: form.sku.trim(),
            name: form.name.trim(),
            description: form.description.trim() || null,

            category_id: form.category_id,
            subcategory_id: form.subcategory_id || null,
            standard_material_size_id:
                form.standard_material_size_id || null,
            tracking_method: form.tracking_method,

            category: selectedCategoryRecord.name,

            unit: form.unit.trim(),
            thickness_mm: numberValue(form.thickness_mm),
            width: numberValue(form.width),
            height: numberValue(form.height),
            diameter: numberValue(form.diameter),
            length: showLengthField
                ? numberValue(form.length)
                : null,
            length_unit: showLengthField
                ? form.length_unit
                : null,
            dimension_unit: form.dimension_unit,

            cost_price: Number(form.cost_price || 0),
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
                body: JSON.stringify(
                    editingProduct
                        ? { id: editingProduct.id, ...payload }
                        : payload
                ),
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.message || 'Unable to save material'
                );
            }

            setSuccess(
                result.message || 'Material saved successfully.'
            );

            setShowForm(false);
            setEditingProduct(null);
            setForm(emptyForm);
            setStandardSizes([]);

            await loadProducts();
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Something went wrong'
            );
        } finally {
            setSaving(false);
        }
    }

    async function toggleProductStatus(product: Product) {
        const action = product.is_active ? 'deactivate' : 'activate';

        if (
            !window.confirm(
                `Are you sure you want to ${action} this material?`
            )
        ) {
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
                throw new Error(
                    result.message || 'Unable to update material'
                );
            }

            setSuccess(
                result.message || 'Material status updated.'
            );

            await loadProducts();
        } catch (err) {
            setError(
                err instanceof Error
                    ? err.message
                    : 'Something went wrong'
            );
        }
    }

    function productSize(product: Product) {
        const dimensions: string[] = [];
        const dimensionUnit =
            product.dimension_unit === 'mm' ? 'mm' : '"';

        if (product.diameter) {
            dimensions.push(
                `Ø ${product.diameter}${dimensionUnit}`
            );
        } else {
            if (product.width) {
                dimensions.push(
                    `${product.width}${dimensionUnit}`
                );
            }

            if (product.height) {
                dimensions.push(
                    `${product.height}${dimensionUnit}`
                );
            }
        }

        if (product.thickness_mm) {
            dimensions.push(`${product.thickness_mm} mm`);
        }

        if (product.length) {
            dimensions.push(
                `${product.length} ${product.length_unit || 'Feet'}`
            );
        }

        return dimensions.length > 0
            ? dimensions.join(' × ')
            : '—';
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

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900">
                        Materials
                    </h1>
                    <p className="mt-1 text-sm text-gray-500">
                        Manage workshop materials, categories and available stock.
                    </p>
                </div>

                {canManage && (
                    <button
                        onClick={openAddForm}
                        className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                    >
                        + Add New Material
                    </button>
                )}
            </div>

            {success && (
                <div className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
                    {success}
                </div>
            )}

            {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                    {error}
                </div>
            )}

            {/* Summary cards */}
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <div className="rounded-xl border border-gray-200 bg-white p-4">
                    <p className="text-sm text-gray-500">Materials</p>
                    <p className="mt-2 text-2xl font-bold text-gray-900">
                        {products.length}
                    </p>
                </div>

                <div className="rounded-xl border border-gray-200 bg-white p-4">
                    <p className="text-sm text-gray-500">Active Materials</p>
                    <p className="mt-2 text-2xl font-bold text-green-600">
                        {activeCount}
                    </p>
                </div>

                <div className="rounded-xl border border-gray-200 bg-white p-4">
                    <p className="text-sm text-gray-500">Low Stock</p>
                    <p className="mt-2 text-2xl font-bold text-amber-600">
                        {lowStockCount}
                    </p>
                </div>

                <div className="rounded-xl border border-gray-200 bg-white p-4">
                    <p className="text-sm text-gray-500">Out of Stock</p>
                    <p className="mt-2 text-2xl font-bold text-red-600">
                        {outOfStockCount}
                    </p>
                </div>
            </div>

            {/* Search and filters */}
            <div className="flex flex-col gap-3 sm:flex-row">
                <input
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search material name, code or category..."
                    className={`${inputClass} flex-1`}
                />

                <select
                    value={selectedCategory}
                    onChange={(event) =>
                        setSelectedCategory(event.target.value)
                    }
                    className={`${inputClass} sm:max-w-xs`}
                >
                    <option value="all">All Categories</option>
                    {categories.map((category) => (
                        <option key={category.id} value={category.id}>
                            {category.name}
                        </option>
                    ))}
                    <option value="uncategorized">Uncategorized</option>
                </select>

                {canManage && (
                    <label className="flex items-center gap-2 text-sm text-gray-700">
                        <input
                            type="checkbox"
                            checked={includeInactive}
                            onChange={(event) =>
                                setIncludeInactive(event.target.checked)
                            }
                            className="h-4 w-4"
                        />
                        Show inactive
                    </label>
                )}
            </div>

            {/* Materials grouped by category */}
            {loading ? (
                <div className="rounded-xl border border-gray-200 bg-white p-10 text-center text-gray-500">
                    Loading materials...
                </div>
            ) : filteredProducts.length === 0 ? (
                <div className="rounded-xl border border-gray-200 bg-white p-10 text-center">
                    <p className="font-medium text-gray-700">
                        No materials found.
                    </p>
                    <p className="mt-1 text-sm text-gray-500">
                        Add a material or change your search filters.
                    </p>
                </div>
            ) : (
                <div className="space-y-5">
                    {groupedProducts.map(
                        ([categoryName, categoryProducts]) => (
                            <section
                                key={categoryName}
                                className="overflow-hidden rounded-xl border border-gray-200 bg-white"
                            >
                                <div className="flex flex-col justify-between gap-2 border-b bg-gray-50 px-5 py-4 sm:flex-row sm:items-center">
                                    <div>
                                        <h2 className="font-semibold text-gray-900">
                                            {categoryName}
                                        </h2>
                                        <p className="mt-1 text-xs text-gray-500">
                                            {categoryProducts.length} material(s)
                                        </p>
                                    </div>
                                </div>

                                <div className="overflow-x-auto">
                                    <table className="w-full text-left text-sm">
                                        <thead className="bg-white text-xs uppercase text-gray-500">
                                            <tr>
                                                <th className="px-4 py-3">Material</th>
                                                <th className="px-4 py-3">Code</th>
                                                <th className="px-4 py-3">Subcategory</th>
                                                <th className="px-4 py-3">Tracking</th>
                                                <th className="px-4 py-3">Dimensions</th>
                                                <th className="px-4 py-3">Available Stock</th>
                                                <th className="px-4 py-3">Reorder Level</th>
                                                <th className="px-4 py-3">Cost Price</th>
                                                <th className="px-4 py-3">Selling Price</th>
                                                <th className="px-4 py-3">Stock Status</th>
                                                {canManage && (
                                                    <th className="px-4 py-3">Actions</th>
                                                )}
                                            </tr>
                                        </thead>

                                        <tbody className="divide-y divide-gray-100">
                                            {categoryProducts.map((product) => {
                                                const status = stockStatus(product);

                                                return (
                                                    <tr
                                                        key={product.id}
                                                        className="hover:bg-gray-50"
                                                    >
                                                        <td className="px-4 py-3">
                                                            <div className="font-medium text-gray-900">
                                                                {product.name}
                                                            </div>
                                                            {!product.is_active && (
                                                                <span className="mt-1 inline-block rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-500">
                                                                    Inactive
                                                                </span>
                                                            )}
                                                        </td>

                                                        <td className="px-4 py-3 text-gray-600">
                                                            {product.sku}
                                                        </td>

                                                        <td className="px-4 py-3 text-gray-600">
                                                            {product.subcategory_name || '—'}
                                                        </td>

                                                        <td className="px-4 py-3">
                                                            <span
                                                                className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${
                                                                    product.tracking_method === 'INDIVIDUAL'
                                                                        ? 'bg-blue-100 text-blue-700'
                                                                        : 'bg-gray-100 text-gray-700'
                                                                }`}
                                                            >
                                                                {product.tracking_method === 'INDIVIDUAL'
                                                                    ? 'Individual'
                                                                    : 'Bulk'}
                                                            </span>
                                                        </td>

                                                        <td className="px-4 py-3 text-gray-600">
                                                            {product.standard_size_name && (
                                                                <div className="mb-1 text-xs font-medium text-blue-700">
                                                                    {product.standard_size_name}
                                                                </div>
                                                            )}
                                                            {productSize(product)}
                                                        </td>

                                                        <td className="px-4 py-3">
                                                            <span className="font-semibold text-gray-900">
                                                                {Number(product.current_stock || 0).toLocaleString('en-LK')}
                                                            </span>
                                                            <span className="ml-1 text-xs text-gray-500">
                                                                {product.unit}
                                                            </span>
                                                        </td>

                                                        <td className="px-4 py-3 text-gray-600">
                                                            {product.reorder_level} {product.unit}
                                                        </td>

                                                        <td className="px-4 py-3 text-gray-600 whitespace-nowrap">
                                                            {formatPrice(product.cost_price)}
                                                        </td>

                                                        <td className="px-4 py-3 text-gray-600 whitespace-nowrap">
                                                            {formatPrice(product.selling_price)}
                                                        </td>

                                                        <td className="px-4 py-3">
                                                            <span
                                                                className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${status.className}`}
                                                            >
                                                                {status.label}
                                                            </span>
                                                        </td>

                                                        {canManage && (
                                                            <td className="px-4 py-3">
                                                                <div className="flex items-center gap-3">
                                                                    <button
                                                                        onClick={() =>
                                                                            openEditForm(product)
                                                                        }
                                                                        className="font-medium text-blue-600 hover:text-blue-800"
                                                                    >
                                                                        Edit
                                                                    </button>

                                                                    <button
                                                                        onClick={() =>
                                                                            toggleProductStatus(product)
                                                                        }
                                                                        className={`font-medium ${
                                                                            product.is_active
                                                                                ? 'text-red-600 hover:text-red-800'
                                                                                : 'text-green-600 hover:text-green-800'
                                                                        }`}
                                                                    >
                                                                        {product.is_active
                                                                            ? 'Deactivate'
                                                                            : 'Activate'}
                                                                    </button>
                                                                </div>
                                                            </td>
                                                        )}
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </section>
                        )
                    )}
                </div>
            )}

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
                                className="text-2xl text-gray-500 hover:text-gray-900"
                            >
                                ×
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="space-y-6 p-6">
                            {/* Basic Information */}
                            <div>
                                <h3 className="mb-3 font-semibold text-gray-900">
                                    Basic Information
                                </h3>

                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <div>
                                        <label className={labelClass}>
                                            Material Name *
                                        </label>
                                        <input
                                            className={inputClass}
                                            value={form.name}
                                            onChange={(event) =>
                                                updateField('name', event.target.value)
                                            }
                                            placeholder="e.g. Box Bar 1 x 1"
                                            required
                                        />
                                    </div>

                                    <div>
                                        <label className={labelClass}>
                                            Material Code *
                                        </label>
                                        <input
                                            className={inputClass}
                                            value={form.sku}
                                            onChange={(event) =>
                                                updateField('sku', event.target.value)
                                            }
                                            placeholder="e.g. STEEL-001"
                                            required
                                        />
                                        <p className="mt-1.5 text-xs text-gray-500">
                                            Selecting a standard material size can automatically fill its material code. You can still edit the code manually.
                                        </p>
                                    </div>

                                    <div>
                                        <label className={labelClass}>
                                            Category *
                                        </label>
                                        <select
                                            className={inputClass}
                                            value={form.category_id}
                                            onChange={(event) =>
                                                handleCategoryChange(event.target.value)
                                            }
                                            required
                                        >
                                            <option value="">Select Category</option>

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
                                        <label className={labelClass}>
                                            Subcategory
                                        </label>
                                        <select
                                            className={inputClass}
                                            value={form.subcategory_id}
                                            onChange={(event) =>
                                                handleSubcategoryChange(event.target.value)
                                            }
                                            disabled={
                                                !form.category_id ||
                                                availableSubcategories.length === 0
                                            }
                                        >
                                            <option value="">
                                                Select Subcategory (Optional)
                                            </option>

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
                                        <label className={labelClass}>
                                            Tracking Method *
                                        </label>
                                        <select
                                            className={inputClass}
                                            value={form.tracking_method}
                                            onChange={(event) =>
                                                updateField(
                                                    'tracking_method',
                                                    event.target.value as 'INDIVIDUAL' | 'BULK'
                                                )
                                            }
                                        >
                                            <option value="INDIVIDUAL">
                                                Individual Piece Tracking
                                            </option>
                                            <option value="BULK">
                                                Bulk Quantity Tracking
                                            </option>
                                        </select>
                                        <p className="mt-1.5 text-xs text-gray-500">
                                            Individual: track each bar, pipe or reusable offcut separately. Bulk: track total quantity.
                                        </p>
                                    </div>

                                    <div>
                                        <label className={labelClass}>
                                            Stock Unit *
                                        </label>
                                        <select
                                            className={inputClass}
                                            value={form.unit}
                                            onChange={(event) =>
                                                updateField('unit', event.target.value)
                                            }
                                        >
                                            {stockUnits.map((unit) => (
                                                <option key={unit} value={unit}>
                                                    {unit}
                                                </option>
                                            ))}

                                            {!stockUnits.includes(form.unit) && (
                                                <option value={form.unit}>
                                                    {form.unit}
                                                </option>
                                            )}
                                        </select>
                                        <p className="mt-1.5 text-xs text-gray-500">
                                            Select how this material will be counted in inventory.
                                        </p>
                                    </div>

                                    <div className="sm:col-span-2">
                                        <label className={labelClass}>Description</label>
                                        <textarea
                                            className={inputClass}
                                            rows={2}
                                            value={form.description}
                                            onChange={(event) =>
                                                updateField(
                                                    'description',
                                                    event.target.value
                                                )
                                            }
                                            placeholder="Optional material description"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Standard Material Size */}
                            <div className="border-t pt-5">
                                <h3 className="mb-3 font-semibold text-gray-900">
                                    Standard Material Size
                                </h3>

                                <div>
                                    <label className={labelClass}>
                                        Select Standard Size
                                    </label>

                                    <select
                                        className={inputClass}
                                        value={form.standard_material_size_id}
                                        onChange={(event) =>
                                            handleStandardSizeChange(event.target.value)
                                        }
                                        disabled={!form.subcategory_id}
                                    >
                                        <option value="">
                                            {form.subcategory_id
                                                ? 'Custom / Manual Size'
                                                : 'Select a subcategory first'}
                                        </option>

                                        {standardSizes.map((size) => (
                                            <option
                                                key={size.id}
                                                value={size.id}
                                            >
                                                {size.size_name}
                                                {size.specification
                                                    ? ` - ${size.specification}`
                                                    : ''}
                                                {size.suggested_sku
                                                    ? ` | Code: ${size.suggested_sku}`
                                                    : ''}
                                            </option>
                                        ))}
                                    </select>

                                    {standardSizeError && (
                                        <p className="mt-2 text-xs text-red-600">
                                            {standardSizeError}
                                        </p>
                                    )}

                                    {!standardSizeError &&
                                        form.subcategory_id &&
                                        standardSizes.length === 0 && (
                                            <p className="mt-2 text-xs text-gray-500">
                                                No active standard sizes are available for this subcategory. You can enter dimensions manually below.
                                            </p>
                                        )}

                                    {form.standard_material_size_id && (
                                        <p className="mt-2 text-xs text-green-700">
                                            Standard size selected. Material name, code and dimensions are automatically filled. You can still edit the material name and code.
                                        </p>
                                    )}
                                </div>
                            </div>

                            {/* Dimensions */}
                            <div className="border-t pt-5">
                                <h3 className="mb-3 font-semibold text-gray-900">
                                    Material Dimensions
                                </h3>

                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <div>
                                        <label className={labelClass}>Dimension Unit</label>
                                        <select
                                            className={inputClass}
                                            value={form.dimension_unit}
                                            disabled={Boolean(form.standard_material_size_id)}
                                            onChange={(event) =>
                                                updateField(
                                                    'dimension_unit',
                                                    event.target.value
                                                )
                                            }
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
                                            onChange={(event) =>
                                                updateField(
                                                    'thickness_mm',
                                                    event.target.value
                                                )
                                            }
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
                                            onChange={(event) =>
                                                updateField('width', event.target.value)
                                            }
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
                                            onChange={(event) =>
                                                updateField('height', event.target.value)
                                            }
                                            placeholder="e.g. 1"
                                        />
                                    </div>

                                    <div>
                                        <label className={labelClass}>
                                            Diameter (Round Pipe)
                                        </label>
                                        <input
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            className={inputClass}
                                            value={form.diameter}
                                            disabled={Boolean(form.standard_material_size_id)}
                                            onChange={(event) =>
                                                updateField('diameter', event.target.value)
                                            }
                                            placeholder="e.g. 1"
                                        />
                                    </div>

                                    {showLengthField && (
                                        <>
                                            <div>
                                                <label className={labelClass}>
                                                    Standard Length
                                                </label>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    step="0.01"
                                                    className={inputClass}
                                                    value={form.length}
                                                    onChange={(event) =>
                                                        updateField('length', event.target.value)
                                                    }
                                                    placeholder="e.g. 20"
                                                />
                                            </div>

                                            <div>
                                                <label className={labelClass}>
                                                    Length Unit
                                                </label>
                                                <select
                                                    className={inputClass}
                                                    value={form.length_unit}
                                                    onChange={(event) =>
                                                        updateField(
                                                            'length_unit',
                                                            event.target.value
                                                        )
                                                    }
                                                >
                                                    {lengthUnits.map((unit) => (
                                                        <option key={unit} value={unit}>
                                                            {unit}
                                                        </option>
                                                    ))}
                                                </select>
                                                <p className="mt-1.5 text-xs text-gray-500">
                                                    Unit used to measure the full material length.
                                                </p>
                                            </div>
                                        </>
                                    )}
                                </div>

                                <p className="mt-3 text-xs text-gray-500">
                                    Width, Height and Diameter use the selected dimension unit.
                                    Thickness is always in millimetres.
                                    {showLengthField
                                        ? ' Standard length and its unit can be entered separately.'
                                        : ' Length is not required for this material.'}
                                </p>
                            </div>

                            {/* Pricing and stock settings */}
                            <div className="border-t pt-5">
                                <h3 className="mb-3 font-semibold text-gray-900">
                                    Pricing & Stock Settings
                                </h3>

                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                                    <div>
                                        <label className={labelClass}>Cost Price (Rs.)</label>
                                        <input
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            className={inputClass}
                                            value={form.cost_price}
                                            onChange={(event) =>
                                                updateField(
                                                    'cost_price',
                                                    event.target.value
                                                )
                                            }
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
                                            onChange={(event) =>
                                                updateField(
                                                    'selling_price',
                                                    event.target.value
                                                )
                                            }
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
                                            onChange={(event) =>
                                                updateField(
                                                    'reorder_level',
                                                    event.target.value
                                                )
                                            }
                                        />
                                    </div>
                                </div>
                            </div>

                            {error && (
                                <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                                    {error}
                                </div>
                            )}

                            <div className="flex flex-col-reverse justify-end gap-3 border-t pt-5 sm:flex-row">
                                <button
                                    type="button"
                                    onClick={() => setShowForm(false)}
                                    className="rounded-lg border border-gray-300 px-5 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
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
                                        : editingProduct
                                            ? 'Update Material'
                                            : 'Save Material'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
