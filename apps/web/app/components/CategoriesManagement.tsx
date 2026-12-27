'use client';

import {
  ZoomIn,
  ChevronDown,
  Layers,
  Shapes,
  Search,
  Plus,
  ImagePlus,
  Pencil,
  Power,
  Boxes,
  Flame,
  CheckCircle2,
  X,
} from 'lucide-react';
import { priority, workshopOrder } from '@/lib/workshopMaterials';
import Image from 'next/image';
import { useCallback, useEffect, useRef, useState, type FormEvent, type ChangeEvent } from 'react';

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
  'w-full rounded-lg border border-(--brand-line) bg-white px-3 py-2.5 text-sm text-gray-900 outline-none focus:border-(--brand-brown) focus:ring-2 focus:ring-(--brand-sand)';

const labelClass = 'mb-1.5 block text-sm font-medium text-gray-700';

const emptyCategoryForm = {
  name: '',
  description: '',
};

const emptySubcategoryForm = {
  name: '',
};

export default function CategoriesManagement({ userRole = 'staff' }: { userRole?: string }) {
  const viewer = useRef<HTMLDialogElement>(null);
  const [preview, setPreview] = useState<{ url: string; name: string } | null>(null);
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

      if (includeInactive && canManage) {
        params.set('include_inactive', 'true');
      }

      const response = await fetch(`/api/categories?${params.toString()}`);

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Failed to load categories');
      }

      setCategories(workshopOrder<Category>(result.categories ?? []));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }, [includeInactive, canManage]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadCategories();
    }, 0);

    return () => clearTimeout(timer);
  }, [loadCategories]);

  // Image upload for categories and subcategories
  async function handleImageUpload(type: ImageType, id: string, file: File) {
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
      setError(err instanceof Error ? err.message : 'Image upload failed.');
    } finally {
      setUploadingImage(null);
    }
  }

  function handleImageInput(event: ChangeEvent<HTMLInputElement>, type: ImageType, id: string) {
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

  function openEditSubcategory(category: Category, subcategory: Subcategory) {
    setSelectedCategory(category);
    setEditingSubcategory(subcategory);

    setSubcategoryForm({
      name: subcategory.name,
    });

    setError('');
    setSuccess('');
    setShowSubcategoryForm(true);
  }

  async function handleCategorySubmit(event: FormEvent<HTMLFormElement>) {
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
                description: categoryForm.description.trim() || null,
              }
            : {
                type: 'category',
                name: categoryForm.name.trim(),
                description: categoryForm.description.trim() || null,
              },
        ),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Unable to save category');
      }

      setSuccess(result.message || 'Category saved successfully.');
      setShowCategoryForm(false);
      setEditingCategory(null);
      setCategoryForm(emptyCategoryForm);

      await loadCategories();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setSaving(false);
    }
  }

  async function handleSubcategorySubmit(event: FormEvent<HTMLFormElement>) {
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
              },
        ),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Unable to save subcategory');
      }

      setSuccess(result.message || 'Subcategory saved successfully.');
      setShowSubcategoryForm(false);
      setEditingSubcategory(null);
      setSelectedCategory(null);
      setSubcategoryForm(emptySubcategoryForm);

      await loadCategories();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setSaving(false);
    }
  }

  async function toggleCategoryStatus(category: Category) {
    const action = category.is_active ? 'deactivate' : 'activate';

    if (!window.confirm(`Are you sure you want to ${action} "${category.name}"?`)) {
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
        throw new Error(result.message || 'Unable to update category');
      }

      setSuccess(result.message || 'Category status updated.');
      await loadCategories();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    }
  }

  async function toggleSubcategoryStatus(subcategory: Subcategory) {
    const action = subcategory.is_active ? 'deactivate' : 'activate';

    if (!window.confirm(`Are you sure you want to ${action} "${subcategory.name}"?`)) {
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
        throw new Error(result.message || 'Unable to update subcategory');
      }

      setSuccess(result.message || 'Subcategory status updated.');
      await loadCategories();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    }
  }

  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const query = search.trim().toLowerCase();
  const visible = categories.flatMap((category) => {
    if (
      !query ||
      [category.name, category.slug, category.description].some((value) =>
        value?.toLowerCase().includes(query),
      )
    )
      return [category];
    const subcategories = category.subcategories.filter((sub) =>
      [sub.name, sub.slug].some((value) => value?.toLowerCase().includes(query)),
    );
    return subcategories.length ? [{ ...category, subcategories }] : [];
  });
  const button =
    'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-lg border border-(--brand-line) bg-white px-3 text-sm font-medium text-(--brand-brown-dark) hover:bg-(--brand-sand) focus-within:ring-2 focus-within:ring-(--brand-brown) disabled:opacity-50';
  const primary =
    'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-(--brand-brown) px-4 text-sm font-semibold text-white hover:bg-(--brand-brown-dark) disabled:opacity-50';
  function picture(item: Category | Subcategory, type: ImageType) {
    const Icon =
      type === 'subcategory'
        ? Shapes
        : priority(item.name) === 0
          ? Layers
          : priority(item.name) === 1
            ? Flame
            : Boxes;
    const url = item.image_url;
    if (url)
      return (
        <button
          type="button"
          aria-label={`Enlarge ${item.name} image`}
          className={`relative shrink-0 cursor-zoom-in overflow-hidden rounded-xl border border-(--brand-line) bg-white transition hover:border-(--brand-brown) focus-visible:outline-2 focus-visible:outline-(--brand-brown) ${type === 'category' ? 'h-24 w-full sm:h-20 sm:w-28' : 'size-16 sm:size-20'}`}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            setPreview({ url, name: item.name });
            viewer.current?.showModal();
          }}
        >
          <Image
            src={url}
            alt=""
            width={480}
            height={480}
            unoptimized
            className="h-full w-full object-contain"
          />
          <ZoomIn
            aria-hidden="true"
            className="absolute bottom-0 right-0 rounded-tl-lg bg-white/90 p-1 text-(--brand-brown)"
            size={22}
          />
        </button>
      );
    return (
      <span
        className={`grid shrink-0 place-items-center rounded-xl bg-(--brand-sand) text-(--brand-brown) ${type === 'subcategory' ? 'size-16 sm:size-20' : 'size-[52px]'}`}
      >
        <Icon size={type === 'category' ? 34 : 28} />
      </span>
    );
  }
  function controls(category: Category, sub?: Subcategory) {
    const item = sub ?? category;
    const type = sub ? 'subcategory' : 'category';
    return (
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={item.name}>
        <label className={button + ' relative cursor-pointer'}>
          <ImagePlus size={16} />
          {uploadingImage === type + '-' + item.id
            ? 'Uploading...'
            : item.image_url
              ? 'Change image'
              : 'Upload image'}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={uploadingImage !== null}
            className="absolute inset-0 w-full cursor-pointer opacity-0"
            onChange={(e) => handleImageInput(e, type, item.id)}
          />
        </label>
        <button
          type="button"
          className={button}
          onClick={() => (sub ? openEditSubcategory(category, sub) : openEditCategory(category))}
        >
          <Pencil size={15} />
          {sub ? 'Edit' : 'Edit category'}
        </button>
        <button
          type="button"
          className={
            button +
            (item.is_active ? ' text-red-700 hover:bg-red-50' : ' text-green-800 hover:bg-green-50')
          }
          onClick={() => (sub ? toggleSubcategoryStatus(sub) : toggleCategoryStatus(category))}
        >
          <Power size={15} />
          {item.is_active ? 'Deactivate' : 'Activate'}
        </button>
      </div>
    );
  }
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Category Management</h1>
          <p className="mt-1 text-sm text-stone-600">
            Select an image to enlarge it. Open a card to see individual material types.
          </p>
        </div>
        {canManage && (
          <button className={primary} onClick={openAddCategory}>
            <Plus size={17} />
            Add Category
          </button>
        )}
      </header>
      <dialog
        ref={viewer}
        aria-labelledby="material-photo-name"
        onClose={() => setPreview(null)}
        className="m-auto w-[min(94vw,54rem)] rounded-2xl bg-white p-4 shadow-xl backdrop:bg-black/65"
      >
        <header className="mb-3 flex items-center justify-between gap-3">
          <strong id="material-photo-name" className="wrap-anywhere">
            {preview?.name}
          </strong>
          <button
            type="button"
            aria-label="Close image"
            onClick={() => viewer.current?.close()}
            className="cursor-pointer rounded-lg border border-(--brand-line) p-3 hover:bg-(--brand-sand)"
          >
            <X size={18} />
          </button>
        </header>
        {preview && (
          <Image
            src={preview.url}
            alt={preview.name}
            width={1200}
            height={900}
            unoptimized
            className="max-h-[75dvh] w-full object-contain"
          />
        )}
      </dialog>
      {success && (
        <p role="status" className="rounded-xl bg-green-50 p-3 text-sm text-green-800">
          {success}
        </p>
      )}
      {error && !showCategoryForm && !showSubcategoryForm && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">
          {error}
        </p>
      )}
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        {(
          [
            [Layers, 'Categories', visible.length],
            [CheckCircle2, 'Active categories', visible.filter((c) => c.is_active).length],
            [Shapes, 'Subcategories', visible.reduce((n, c) => n + c.subcategories.length, 0)],
          ] as const
        ).map(([Icon, label, count]) => (
          <div
            key={label}
            className="flex min-w-0 flex-col gap-2 rounded-xl border border-(--brand-line) bg-white p-3 shadow-sm sm:flex-row sm:items-center sm:gap-4 sm:p-5"
          >
            <span className="w-fit rounded-xl bg-(--brand-sand) p-2 text-(--brand-brown)">
              <Icon size={20} />
            </span>
            <div className="text-xs text-stone-600 wrap-anywhere sm:text-sm">
              {label}
              <strong className="block text-2xl text-stone-900">{loading ? '…' : count}</strong>
            </div>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-(--brand-line) bg-white p-4 shadow-sm">
        <label className="flex min-h-11 min-w-0 flex-[1_1_18rem] items-center gap-2 rounded-lg border border-(--brand-line) px-3 focus-within:ring-2 focus-within:ring-(--brand-brown)">
          <Search size={17} className="shrink-0 text-(--brand-brown)" />
          <input
            type="search"
            aria-label="Search categories and subcategories"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setExpanded({});
            }}
            className="min-w-0 flex-1 text-sm outline-none"
            placeholder="Search categories or subcategories…"
          />
        </label>
        {canManage && (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-(--brand-brown)"
              checked={includeInactive}
              onChange={(e) => setIncludeInactive(e.target.checked)}
            />
            Show inactive categories
          </label>
        )}
      </div>
      {loading ? (
        <p role="status">Loading categories...</p>
      ) : !visible.length && !error ? (
        <div className="rounded-xl bg-white p-8 text-center">
          No categories found.{' '}
          {query && (
            <button
              className={button}
              onClick={() => {
                setSearch('');
                setExpanded({});
              }}
            >
              Clear search
            </button>
          )}
        </div>
      ) : (
        <div className="grid items-start gap-3 xl:grid-cols-2">
          {visible.map((category) => {
            const open = expanded[category.id] ?? Boolean(query);
            const example =
              !category.image_url &&
              category.subcategories.find((sub) => sub.image_url && sub.is_active);
            const count = category.subcategories.length;
            return (
              <article
                key={category.id}
                className="min-w-0 overflow-hidden rounded-2xl border border-(--brand-line) bg-white shadow-sm transition hover:shadow-md"
              >
                <div className="flex flex-col gap-3 px-3 py-2.5 sm:flex-row sm:items-center">
                  {category.image_url ? (
                    picture(category, 'category')
                  ) : example ? (
                    <figure className="shrink-0 text-center sm:w-28">
                      {picture(example, 'category')}
                      <figcaption className="mt-1 text-xs text-stone-600 wrap-anywhere">
                        {example.name}
                      </figcaption>
                    </figure>
                  ) : (
                    <div className="grid h-20 shrink-0 place-items-center rounded-xl bg-(--brand-sand) sm:h-20 sm:w-28">
                      {picture(category, 'category')}
                    </div>
                  )}
                  <span className="min-w-0 flex-1 wrap-anywhere">
                    <span className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        className="cursor-pointer text-left text-base font-bold leading-tight hover:text-(--brand-brown)"
                        aria-expanded={open}
                        aria-controls={`types-${category.id}`}
                        onClick={() => setExpanded((old) => ({ ...old, [category.id]: !open }))}
                      >
                        {category.name}
                      </button>
                      <span
                        className={
                          'rounded-full px-2 py-0.5 text-xs font-semibold ' +
                          (category.is_active
                            ? 'bg-green-50 text-green-800'
                            : 'bg-stone-100 text-stone-600')
                        }
                      >
                        {category.is_active ? 'Active' : 'Inactive'}
                      </span>
                      <button
                        type="button"
                        aria-expanded={open}
                        aria-controls={`types-${category.id}`}
                        onClick={() => setExpanded((old) => ({ ...old, [category.id]: !open }))}
                        className="ml-auto inline-flex min-h-8 cursor-pointer items-center gap-2 rounded-lg text-sm font-semibold text-(--brand-brown) hover:underline"
                      >
                        {open
                          ? 'Hide'
                          : count
                            ? count + (count === 1 ? ' type' : ' types')
                            : 'Details'}
                        <ChevronDown size={17} className={open ? 'rotate-180' : ''} />
                      </button>
                    </span>
                    {category.description && (
                      <span className="block text-sm text-stone-600">{category.description}</span>
                    )}
                    <span className="mt-1.5 flex flex-wrap gap-1">
                      {category.subcategories.map((sub) => (
                        <span
                          key={sub.id}
                          className="rounded-md bg-(--brand-sand) px-2 py-0.5 text-xs font-medium text-stone-800"
                        >
                          {sub.name}
                          {!sub.is_active && ' (inactive)'}
                        </span>
                      ))}
                    </span>
                  </span>
                </div>
                <div
                  id={`types-${category.id}`}
                  hidden={!open}
                  className="border-t border-(--brand-line) p-4"
                >
                  {canManage && (
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                      {controls(category)}
                      <button
                        className={primary}
                        disabled={!category.is_active}
                        onClick={() => openAddSubcategory(category)}
                      >
                        <Plus size={16} />
                        Add Subcategory
                      </button>
                    </div>
                  )}
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                    <h3 className="text-sm font-semibold">Subcategories</h3>
                    <p className="text-xs text-stone-500">
                      Recommended image: 512 × 512 px (square, 1:1) · JPG, PNG or WEBP · up to 5 MB
                    </p>
                  </div>
                  {!category.subcategories.length && (
                    <p className="rounded-lg bg-stone-50 p-4 text-sm text-stone-600">
                      No subcategories available.
                    </p>
                  )}
                  <ul className="divide-y divide-(--brand-sand)">
                    {category.subcategories.map((sub) => (
                      <li
                        key={sub.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <div className="flex min-w-0 items-center gap-3 text-sm font-semibold wrap-anywhere">
                          {picture(sub, 'subcategory')}
                          <span>
                            {sub.name}
                            {!sub.is_active && (
                              <span className="block text-xs text-stone-500">Inactive</span>
                            )}
                          </span>
                        </div>
                        {canManage && controls(category, sub)}
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            );
          })}
        </div>
      )}
      {/* Add / Edit Category Modal */}
      {showCategoryForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b px-6 py-4">
              <h2 className="text-lg font-bold text-gray-900">
                {editingCategory ? 'Edit Category' : 'Add New Category'}
              </h2>

              <button
                type="button"
                onClick={() => setShowCategoryForm(false)}
                aria-label="Close"
                className="rounded-lg p-2 hover:bg-(--brand-sand)"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCategorySubmit} className="space-y-4 p-6">
              {error && (
                <p role="alert" className="text-sm text-red-700">
                  {error}
                </p>
              )}

              <div>
                <label className={labelClass}>Category Name *</label>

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
                <label className={labelClass}>Description</label>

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
                  className="rounded-lg border border-(--brand-line) px-5 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-(--brand-brown) px-5 py-2.5 text-sm font-semibold text-white hover:bg-(--brand-brown-dark) disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingCategory ? 'Update Category' : 'Save Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Subcategory Modal */}
      {showSubcategoryForm && selectedCategory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b px-6 py-4">
              <div>
                <h2 className="text-lg font-bold text-gray-900">
                  {editingSubcategory ? 'Edit Subcategory' : 'Add Subcategory'}
                </h2>

                <p className="mt-1 text-xs text-gray-500">Category: {selectedCategory.name}</p>
              </div>

              <button
                type="button"
                onClick={() => setShowSubcategoryForm(false)}
                aria-label="Close"
                className="rounded-lg p-2 hover:bg-(--brand-sand)"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubcategorySubmit} className="space-y-4 p-6">
              {error && (
                <p role="alert" className="text-sm text-red-700">
                  {error}
                </p>
              )}

              <div>
                <label className={labelClass}>Subcategory Name *</label>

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
                  className="rounded-lg border border-(--brand-line) px-5 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-(--brand-brown) px-5 py-2.5 text-sm font-semibold text-white hover:bg-(--brand-brown-dark) disabled:opacity-50"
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
