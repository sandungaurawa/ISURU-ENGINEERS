
'use client';

import Image from 'next/image';
import {
    useCallback,
    useEffect,
    useState,
    type FormEvent,
    type ChangeEvent,
} from 'react';

type Subcategory = {
    id: string;
    category_id: string;
    name: string;
    slug: string;
    image_path: string | null;
    image_url: string | null;
    is_active: boolean;
};

type Category = {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    image_path: string | null;
    image_url: string | null;
    is_active: boolean;
    subcategories: Subcategory[];
};

type ImageType = 'category' | 'subcategory';

const inputClass =
    'w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100';

const labelClass = 'mb-1.5 block text-sm font-medium text-gray-700';

const emptyCategoryForm = {
    name: '',
    description: '',
};

const emptySubcategoryForm = {
    name: '',
};

export default function CategoriesManagement({
    userRole = 'staff',
}: {
    userRole?: string;
}) {
    const [categories, setCategories] = useState<Category[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [includeInactive, setIncludeInactive] = useState(false);

    const [showCategoryForm, setShowCategoryForm] = useState(false);
    const [showSubcategoryForm, setShowSubcategoryForm] = useState(false);

    const [editingCategory, setEditingCategory] = useState<Category | null>(null);
    const [editingSubcategory, setEditingSubcategory] = useState<Subcategory | null>(null);
    const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);

    const [categoryForm, setCategoryForm] = useState(emptyCategoryForm);
    const [subcategoryForm, setSubcategoryForm] = useState(emptySubcategoryForm);

    const [saving, setSaving] = useState(false);
    const [uploadingImage, setUploadingImage] = useState<string | null>(null);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');

    const canManage = ['admin', 'manager'].includes(userRole);

    const loadCategories = useCallback(async () => {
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
                `/api/categories?${params.toString()}`
            );

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.message || 'Failed to load categories');
            }

            setCategories(result.categories || []);
        } catch (err) {
            setError(
                err instanceof Error ? err.message : 'Something went wrong'
            );
        } finally {
            setLoading(false);
        }
    }, [search, includeInactive, canManage]);

    useEffect(() => {
        const timer = setTimeout(() => {
            void loadCategories();
        }, 300);

        return () => clearTimeout(timer);
    }, [loadCategories]);

    // Image upload for categories and subcategories
    async function handleImageUpload(
        type: ImageType,
        id: string,
        file: File
    ) {
        setError('');
        setSuccess('');

        const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];

        if (!allowedTypes.includes(file.type)) {
            setError('Please select a JPG, PNG or WEBP image.');
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            setError('Image size must be less than 5MB.');
            return;
        }

        const uploadKey = `${type}-${id}`;
        setUploadingImage(uploadKey);

        try {
            const formData = new FormData();

            formData.append('type', type);
            formData.append('id', id);
            formData.append('file', file);

            const response = await fetch('/api/categories/upload-image', {
                method: 'POST',
                body: formData,
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.message || 'Image upload failed.');
            }

            setSuccess(result.message || 'Image uploaded successfully.');

            await loadCategories();
        } catch (err) {
            setError(
                err instanceof Error ? err.message : 'Image upload failed.'
            );
        } finally {
            setUploadingImage(null);
        }
    }

    function handleImageInput(
        event: ChangeEvent<HTMLInputElement>,
        type: ImageType,
        id: string
    ) {
        const file = event.target.files?.[0];

        if (file) {
            void handleImageUpload(type, id, file);
        }

        // Allows selecting the same image again
        event.target.value = '';
    }

    function openAddCategory() {
        setEditingCategory(null);
        setCategoryForm(emptyCategoryForm);
        setError('');
        setSuccess('');
        setShowCategoryForm(true);
    }

    function openEditCategory(category: Category) {
        setEditingCategory(category);

        setCategoryForm({
            name: category.name,
            description: category.description || '',
        });

        setError('');
        setSuccess('');
        setShowCategoryForm(true);
    }

    function openAddSubcategory(category: Category) {
        setSelectedCategory(category);
        setEditingSubcategory(null);
        setSubcategoryForm(emptySubcategoryForm);
        setError('');
        setSuccess('');
        setShowSubcategoryForm(true);
    }

    function openEditSubcategory(
        category: Category,
        subcategory: Subcategory
    ) {
        setSelectedCategory(category);
        setEditingSubcategory(subcategory);

        setSubcategoryForm({
            name: subcategory.name,
        });

        setError('');
        setSuccess('');
        setShowSubcategoryForm(true);
    }

    async function handleCategorySubmit(
        event: FormEvent<HTMLFormElement>
    ) {
        event.preventDefault();

        setError('');
        setSuccess('');

        if (!categoryForm.name.trim()) {
            setError('Category name is required.');
            return;
        }

        setSaving(true);

        try {
            const response = await fetch('/api/categories', {
                method: editingCategory ? 'PATCH' : 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(
                    editingCategory
                        ? {
                              type: 'category',
                              id: editingCategory.id,
                              name: categoryForm.name.trim(),
                              description:
                                  categoryForm.description.trim() || null,
                          }
                        : {
                              type: 'category',
                              name: categoryForm.name.trim(),
                              description:
                                  categoryForm.description.trim() || null,
                          }
                ),
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.message || 'Unable to save category'
                );
            }

            setSuccess(result.message || 'Category saved successfully.');
            setShowCategoryForm(false);
            setEditingCategory(null);
            setCategoryForm(emptyCategoryForm);

            await loadCategories();
        } catch (err) {
            setError(
                err instanceof Error ? err.message : 'Something went wrong'
            );
        } finally {
            setSaving(false);
        }
    }

    async function handleSubcategorySubmit(
        event: FormEvent<HTMLFormElement>
    ) {
        event.preventDefault();

        setError('');
        setSuccess('');

        if (!selectedCategory || !subcategoryForm.name.trim()) {
            setError('Subcategory name is required.');
            return;
        }

        setSaving(true);

        try {
            const response = await fetch('/api/categories', {
                method: editingSubcategory ? 'PATCH' : 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(
                    editingSubcategory
                        ? {
                              type: 'subcategory',
                              id: editingSubcategory.id,
                              name: subcategoryForm.name.trim(),
                          }
                        : {
                              type: 'subcategory',
                              category_id: selectedCategory.id,
                              name: subcategoryForm.name.trim(),
                          }
                ),
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.message || 'Unable to save subcategory'
                );
            }

            setSuccess(result.message || 'Subcategory saved successfully.');
            setShowSubcategoryForm(false);
            setEditingSubcategory(null);
            setSelectedCategory(null);
            setSubcategoryForm(emptySubcategoryForm);

            await loadCategories();
        } catch (err) {
            setError(
                err instanceof Error ? err.message : 'Something went wrong'
            );
        } finally {
            setSaving(false);
        }
    }

    async function toggleCategoryStatus(category: Category) {
        const action = category.is_active ? 'deactivate' : 'activate';

        if (
            !window.confirm(
                `Are you sure you want to ${action} "${category.name}"?`
            )
        ) {
            return;
        }

        setError('');
        setSuccess('');

        try {
            const response = await fetch('/api/categories', {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    type: 'category',
                    id: category.id,
                    is_active: !category.is_active,
                }),
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.message || 'Unable to update category'
                );
            }

            setSuccess(result.message || 'Category status updated.');
            await loadCategories();
        } catch (err) {
            setError(
                err instanceof Error ? err.message : 'Something went wrong'
            );
        }
    }

    async function toggleSubcategoryStatus(subcategory: Subcategory) {
        const action = subcategory.is_active ? 'deactivate' : 'activate';

        if (
            !window.confirm(
                `Are you sure you want to ${action} "${subcategory.name}"?`
            )
        ) {
            return;
        }

        setError('');
        setSuccess('');

        try {
            const response = await fetch('/api/categories', {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    type: 'subcategory',
                    id: subcategory.id,
                    is_active: !subcategory.is_active,
                }),
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(
                    result.message || 'Unable to update subcategory'
                );
            }

            setSuccess(result.message || 'Subcategory status updated.');
            await loadCategories();
        } catch (err) {
            setError(
                err instanceof Error ? err.message : 'Something went wrong'
            );
        }
    }

    const activeCount = categories.filter(
        (item) => item.is_active
    ).length;

    const subcategoryCount = categories.reduce(
        (total, category) => total + category.subcategories.length,
        0
    );

    return (
        <div className="space-y-6">

            {/* Header */}
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900">
                        Category Management
                    </h1>

                    <p className="mt-1 text-sm text-gray-500">
                        Organize products into categories and subcategories.
                    </p>
                </div>

                {canManage && (
                    <button
                        type="button"
                        onClick={openAddCategory}
                        className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
                    >
                        + Add Category
                    </button>
                )}
            </div>

            {/* Messages */}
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

            {/* Statistics */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">

                <div className="rounded-xl border border-gray-200 bg-white p-4">
                    <p className="text-sm text-gray-500">Categories Shown</p>
                    <p className="mt-2 text-2xl font-bold text-gray-900">
                        {categories.length}
                    </p>
                </div>

                <div className="rounded-xl border border-gray-200 bg-white p-4">
                    <p className="text-sm text-gray-500">Active Categories</p>
                    <p className="mt-2 text-2xl font-bold text-green-600">
                        {activeCount}
                    </p>
                </div>

                <div className="rounded-xl border border-gray-200 bg-white p-4">
                    <p className="text-sm text-gray-500">Subcategories Shown</p>
                    <p className="mt-2 text-2xl font-bold text-gray-900">
                        {subcategoryCount}
                    </p>
                </div>

            </div>

            {/* Search */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">

                <input
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search categories..."
                    className={`${inputClass} flex-1`}
                />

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
                        Show inactive categories
                    </label>
                )}

            </div>

            {/* Category List */}
            {loading ? (
                <div className="rounded-xl border border-gray-200 bg-white px-4 py-12 text-center text-sm text-gray-500">
                    Loading categories...
                </div>
            ) : categories.length === 0 ? (
                <div className="rounded-xl border border-gray-200 bg-white px-4 py-12 text-center text-sm text-gray-500">
                    No categories found.
                </div>
            ) : (
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">

                    {categories.map((category) => (

                        <div
                            key={category.id}
                            className={`overflow-hidden rounded-xl border bg-white shadow-sm ${
                                category.is_active
                                    ? 'border-gray-200'
                                    : 'border-gray-300 opacity-75'
                            }`}
                        >

                            {/* Category Header */}
                            <div className="flex items-start gap-4 border-b border-gray-100 p-5">

                                <div className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gray-100 text-2xl">

                                    {category.image_url ? (
                                        <Image
                                            src={category.image_url}
                                            alt={category.name}
                                            width={64}
                                            height={64}
                                            unoptimized
                                            className="h-16 w-16 object-cover"
                                        />
                                    ) : (
                                        <span>📦</span>
                                    )}

                                </div>

                                <div className="min-w-0 flex-1">

                                    <div className="flex flex-wrap items-center gap-2">
                                        <h2 className="font-semibold text-gray-900">
                                            {category.name}
                                        </h2>

                                        <span
                                            className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                                                category.is_active
                                                    ? 'bg-green-100 text-green-700'
                                                    : 'bg-gray-100 text-gray-600'
                                            }`}
                                        >
                                            {category.is_active ? 'Active' : 'Inactive'}
                                        </span>
                                    </div>

                                    <p className="mt-1 text-sm text-gray-500">
                                        {category.description || 'No description'}
                                    </p>

                                    <p className="mt-2 text-xs text-gray-400">
                                        {category.subcategories.length} subcategories
                                    </p>

                                    {/* Category Image Upload */}
                                    {canManage && (
                                        <label className="mt-3 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100">

                                            {uploadingImage === `category-${category.id}`
                                                ? 'Uploading...'
                                                : category.image_url
                                                  ? 'Change Image'
                                                  : 'Upload Image'}

                                            <input
                                                type="file"
                                                accept="image/jpeg,image/png,image/webp"
                                                className="hidden"
                                                disabled={uploadingImage !== null}
                                                onChange={(event) =>
                                                    handleImageInput(
                                                        event,
                                                        'category',
                                                        category.id
                                                    )
                                                }
                                            />

                                        </label>
                                    )}

                                </div>

                            </div>

                            {/* Subcategories */}
                            <div className="p-5">

                                <div className="mb-3 flex items-center justify-between">
                                    <h3 className="text-sm font-semibold text-gray-800">
                                        Subcategories
                                    </h3>

                                    {canManage && (
                                        <button
                                            type="button"
                                            onClick={() => openAddSubcategory(category)}
                                            disabled={!category.is_active}
                                            className="text-xs font-semibold text-blue-600 hover:text-blue-800 disabled:cursor-not-allowed disabled:opacity-40"
                                        >
                                            + Add Subcategory
                                        </button>
                                    )}
                                </div>

                                {category.subcategories.length === 0 ? (
                                    <p className="rounded-lg bg-gray-50 px-3 py-4 text-center text-xs text-gray-500">
                                        No subcategories available.
                                    </p>
                                ) : (

                                    <div className="space-y-2">

                                        {category.subcategories.map((subcategory) => (

                                            <div
                                                key={subcategory.id}
                                                className="flex items-center justify-between gap-3 rounded-lg bg-gray-50 px-3 py-2.5"
                                            >

                                                <div className="flex min-w-0 items-center gap-2">

                                                    {/* Subcategory Image Preview */}
                                                    <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md bg-white text-lg">

                                                        {subcategory.image_url ? (
                                                            <Image
                                                                src={subcategory.image_url}
                                                                alt={subcategory.name}
                                                                width={40}
                                                                height={40}
                                                                unoptimized
                                                                className="h-10 w-10 object-cover"
                                                            />
                                                        ) : (
                                                            <span>📦</span>
                                                        )}

                                                    </div>

                                                    <div className="min-w-0">
                                                        <span className="block truncate text-sm text-gray-700">
                                                            {subcategory.name}
                                                        </span>

                                                        {!subcategory.is_active && (
                                                            <span className="text-xs text-gray-500">
                                                                Inactive
                                                            </span>
                                                        )}
                                                    </div>

                                                </div>

                                                {canManage && (
                                                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-3 text-xs">

                                                        {/* Subcategory Image Upload */}
                                                        <label className="cursor-pointer font-medium text-purple-600 hover:text-purple-800">

                                                            {uploadingImage === `subcategory-${subcategory.id}`
                                                                ? 'Uploading...'
                                                                : subcategory.image_url
                                                                  ? 'Change Image'
                                                                  : 'Upload Image'}

                                                            <input
                                                                type="file"
                                                                accept="image/jpeg,image/png,image/webp"
                                                                className="hidden"
                                                                disabled={uploadingImage !== null}
                                                                onChange={(event) =>
                                                                    handleImageInput(
                                                                        event,
                                                                        'subcategory',
                                                                        subcategory.id
                                                                    )
                                                                }
                                                            />

                                                        </label>

                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                openEditSubcategory(
                                                                    category,
                                                                    subcategory
                                                                )
                                                            }
                                                            className="font-medium text-blue-600 hover:text-blue-800"
                                                        >
                                                            Edit
                                                        </button>

                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                toggleSubcategoryStatus(subcategory)
                                                            }
                                                            className={`font-medium ${
                                                                subcategory.is_active
                                                                    ? 'text-red-600 hover:text-red-800'
                                                                    : 'text-green-600 hover:text-green-800'
                                                            }`}
                                                        >
                                                            {subcategory.is_active ? 'Deactivate' : 'Activate'}
                                                        </button>

                                                    </div>
                                                )}

                                            </div>

                                        ))}

                                    </div>

                                )}

                                {/* Category Actions */}
                                {canManage && (
                                    <div className="mt-4 flex flex-wrap gap-3 border-t border-gray-100 pt-4">

                                        <button
                                            type="button"
                                            onClick={() => openEditCategory(category)}
                                            className="text-sm font-medium text-blue-600 hover:text-blue-800"
                                        >
                                            Edit Category
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() => toggleCategoryStatus(category)}
                                            className={`text-sm font-medium ${
                                                category.is_active
                                                    ? 'text-red-600 hover:text-red-800'
                                                    : 'text-green-600 hover:text-green-800'
                                            }`}
                                        >
                                            {category.is_active
                                                ? 'Deactivate Category'
                                                : 'Activate Category'}
                                        </button>

                                    </div>
                                )}

                            </div>

                        </div>

                    ))}

                </div>
            )}

            {/* Add / Edit Category Modal */}
            {showCategoryForm && (

                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">

                    <div className="w-full max-w-lg overflow-hidden rounded-xl bg-white shadow-xl">

                        <div className="flex items-center justify-between border-b px-6 py-4">
                            <h2 className="text-lg font-bold text-gray-900">
                                {editingCategory ? 'Edit Category' : 'Add New Category'}
                            </h2>

                            <button
                                type="button"
                                onClick={() => setShowCategoryForm(false)}
                                className="text-2xl text-gray-500 hover:text-gray-900"
                            >
                                ×
                            </button>
                        </div>

                        <form
                            onSubmit={handleCategorySubmit}
                            className="space-y-4 p-6"
                        >

                            <div>
                                <label className={labelClass}>
                                    Category Name *
                                </label>

                                <input
                                    className={inputClass}
                                    value={categoryForm.name}
                                    onChange={(event) =>
                                        setCategoryForm((previous) => ({
                                            ...previous,
                                            name: event.target.value,
                                        }))
                                    }
                                    placeholder="e.g. Steel & Metal Sections"
                                    required
                                />
                            </div>

                            <div>
                                <label className={labelClass}>
                                    Description
                                </label>

                                <textarea
                                    className={inputClass}
                                    rows={3}
                                    value={categoryForm.description}
                                    onChange={(event) =>
                                        setCategoryForm((previous) => ({
                                            ...previous,
                                            description: event.target.value,
                                        }))
                                    }
                                    placeholder="Short category description"
                                />
                            </div>

                            <div className="flex flex-col-reverse justify-end gap-3 border-t pt-4 sm:flex-row">

                                <button
                                    type="button"
                                    onClick={() => setShowCategoryForm(false)}
                                    className="rounded-lg border border-gray-300 px-5 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                                >
                                    Cancel
                                </button>

                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                                >
                                    {saving
                                        ? 'Saving...'
                                        : editingCategory
                                          ? 'Update Category'
                                          : 'Save Category'}
                                </button>

                            </div>

                        </form>

                    </div>

                </div>

            )}

            {/* Add / Edit Subcategory Modal */}
            {showSubcategoryForm && selectedCategory && (

                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">

                    <div className="w-full max-w-lg overflow-hidden rounded-xl bg-white shadow-xl">

                        <div className="flex items-center justify-between border-b px-6 py-4">

                            <div>
                                <h2 className="text-lg font-bold text-gray-900">
                                    {editingSubcategory
                                        ? 'Edit Subcategory'
                                        : 'Add Subcategory'}
                                </h2>

                                <p className="mt-1 text-xs text-gray-500">
                                    Category: {selectedCategory.name}
                                </p>
                            </div>

                            <button
                                type="button"
                                onClick={() => setShowSubcategoryForm(false)}
                                className="text-2xl text-gray-500 hover:text-gray-900"
                            >
                                ×
                            </button>

                        </div>

                        <form
                            onSubmit={handleSubcategorySubmit}
                            className="space-y-4 p-6"
                        >

                            <div>
                                <label className={labelClass}>
                                    Subcategory Name *
                                </label>

                                <input
                                    className={inputClass}
                                    value={subcategoryForm.name}
                                    onChange={(event) =>
                                        setSubcategoryForm({
                                            name: event.target.value,
                                        })
                                    }
                                    placeholder="e.g. Box Bar"
                                    required
                                />
                            </div>

                            <div className="flex flex-col-reverse justify-end gap-3 border-t pt-4 sm:flex-row">

                                <button
                                    type="button"
                                    onClick={() => setShowSubcategoryForm(false)}
                                    className="rounded-lg border border-gray-300 px-5 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                                >
                                    Cancel
                                </button>

                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                                >
                                    {saving
                                        ? 'Saving...'
                                        : editingSubcategory
                                          ? 'Update Subcategory'
                                          : 'Save Subcategory'}
                                </button>

                            </div>

                        </form>

                    </div>

                </div>

            )}

        </div>
    );
}
