
import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/session';
import { supabaseAdmin } from '@/lib/supabase/admin';

const allowedRoles = ['admin', 'manager'];

function isValidOrigin(request: Request) {
    const origin = request.headers.get('origin');
    const host = request.headers.get('host');

    if (!origin || !host) return false;

    try {
        return new URL(origin).host === host;
    } catch {
        return false;
    }
}

function createSlug(value: string) {
    return value
        .trim()
        .toLowerCase()
        .replace(/&/g, 'and')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
}

function hasValidText(value: unknown): value is string {
    return typeof value === 'string' && value.trim().length > 0;
}

function isObject(value: unknown): value is Record<string, unknown> {
    return (
        typeof value === 'object' &&
        value !== null &&
        !Array.isArray(value)
    );
}

async function readJsonBody(request: Request) {
    try {
        const body: unknown = await request.json();

        if (!isObject(body)) {
            return null;
        }

        return body;
    } catch {
        return null;
    }
}

function handleDatabaseError(error: { code?: string }) {
    return error.code === '23505';
}

// GET: Retrieve categories and subcategories
export async function GET(request: Request) {
    try {
        const user = await getCurrentUser();

        if (!user) {
            return NextResponse.json(
                { message: 'Unauthorized' },
                { status: 401 }
            );
        }

        const { searchParams } = new URL(request.url);

        const search = searchParams.get('search')?.trim() || '';
        const includeInactive =
            searchParams.get('include_inactive') === 'true';

        if (includeInactive && !allowedRoles.includes(user.role)) {
            return NextResponse.json(
                { message: 'Permission denied' },
                { status: 403 }
            );
        }

        let categoryQuery = supabaseAdmin
            .from('categories')
            .select('*')
            .order('name', { ascending: true });

        if (!includeInactive) {
            categoryQuery = categoryQuery.eq('is_active', true);
        }

        if (search) {
            const safeSearch = search.replace(/[,%()]/g, '');

            if (safeSearch) {
                categoryQuery = categoryQuery.or(
                    `name.ilike.%${safeSearch}%,slug.ilike.%${safeSearch}%`
                );
            }
        }

        const { data: categories, error: categoryError } =
            await categoryQuery;

        if (categoryError) {
            console.error('Categories GET error:', categoryError);

            return NextResponse.json(
                { message: 'Failed to load categories' },
                { status: 500 }
            );
        }

        const categoryIds = (categories || []).map(
            (category) => category.id
        );

        let subcategories: Record<string, unknown>[] = [];

        if (categoryIds.length > 0) {
            let subcategoryQuery = supabaseAdmin
                .from('subcategories')
                .select('*')
                .in('category_id', categoryIds)
                .order('name', { ascending: true });

            if (!includeInactive) {
                subcategoryQuery = subcategoryQuery.eq(
                    'is_active',
                    true
                );
            }

            const { data, error } = await subcategoryQuery;

            if (error) {
                console.error('Subcategories GET error:', error);

                return NextResponse.json(
                    { message: 'Failed to load subcategories' },
                    { status: 500 }
                );
            }

            subcategories = data || [];
        }

        const result = (categories || []).map((category) => ({
            ...category,

            image_url: category.image_path
                ? supabaseAdmin.storage
                      .from('category-images')
                      .getPublicUrl(category.image_path).data.publicUrl
                : null,

            subcategories: subcategories
                .filter(
                    (subcategory) =>
                        subcategory.category_id === category.id
                )
                .map((subcategory) => ({
                    ...subcategory,

                    image_url: subcategory.image_path
                        ? supabaseAdmin.storage
                              .from('category-images')
                              .getPublicUrl(
                                  subcategory.image_path as string
                              ).data.publicUrl
                        : null,
                })),
        }));

        return NextResponse.json({
            categories: result,
        });

    } catch (error) {
        console.error('Categories GET error:', error);

        return NextResponse.json(
            { message: 'Internal server error' },
            { status: 500 }
        );
    }
}

// POST: Create category or subcategory
export async function POST(request: Request) {
    try {
        if (!isValidOrigin(request)) {
            return NextResponse.json(
                { message: 'Invalid request origin' },
                { status: 403 }
            );
        }

        const user = await getCurrentUser();

        if (!user) {
            return NextResponse.json(
                { message: 'Unauthorized' },
                { status: 401 }
            );
        }

        if (!allowedRoles.includes(user.role)) {
            return NextResponse.json(
                { message: 'Permission denied' },
                { status: 403 }
            );
        }

        const body = await readJsonBody(request);

        if (!body) {
            return NextResponse.json(
                { message: 'Invalid JSON request body' },
                { status: 400 }
            );
        }

        const { type } = body;

        // Create main category
        if (type === 'category') {
            const { name, description, slug } = body;

            if (!hasValidText(name)) {
                return NextResponse.json(
                    { message: 'Category name is required' },
                    { status: 400 }
                );
            }

            if (
                description !== undefined &&
                description !== null &&
                typeof description !== 'string'
            ) {
                return NextResponse.json(
                    { message: 'Invalid description' },
                    { status: 400 }
                );
            }

            const categoryName = name.trim();

            const categorySlug = hasValidText(slug)
                ? createSlug(slug)
                : createSlug(categoryName);

            if (!categorySlug) {
                return NextResponse.json(
                    { message: 'Invalid category name or slug' },
                    { status: 400 }
                );
            }

            const cleanDescription =
                typeof description === 'string'
                    ? description.trim() || null
                    : null;

            const { data, error } = await supabaseAdmin
                .from('categories')
                .insert({
                    name: categoryName,
                    slug: categorySlug,
                    description: cleanDescription,
                    is_active: true,
                    updated_at: new Date().toISOString(),
                })
                .select()
                .single();

            if (error) {
                if (handleDatabaseError(error)) {
                    return NextResponse.json(
                        { message: 'This category already exists' },
                        { status: 409 }
                    );
                }

                console.error('Category POST error:', error);

                return NextResponse.json(
                    { message: 'Failed to create category' },
                    { status: 500 }
                );
            }

            return NextResponse.json(
                {
                    message: 'Category created successfully',
                    category: data,
                },
                { status: 201 }
            );
        }

        // Create subcategory
        if (type === 'subcategory') {
            const { category_id, name, slug } = body;

            if (
                !hasValidText(category_id) ||
                !hasValidText(name)
            ) {
                return NextResponse.json(
                    {
                        message:
                            'Category and subcategory name are required',
                    },
                    { status: 400 }
                );
            }

            const subcategoryName = name.trim();

            const subcategorySlug = hasValidText(slug)
                ? createSlug(slug)
                : createSlug(subcategoryName);

            if (!subcategorySlug) {
                return NextResponse.json(
                    { message: 'Invalid subcategory name or slug' },
                    { status: 400 }
                );
            }

            const { data: parentCategory, error: parentError } =
                await supabaseAdmin
                    .from('categories')
                    .select('id')
                    .eq('id', category_id.trim())
                    .eq('is_active', true)
                    .maybeSingle();

            if (parentError) {
                console.error('Parent category lookup error:', parentError);

                return NextResponse.json(
                    { message: 'Unable to validate selected category' },
                    { status: 500 }
                );
            }

            if (!parentCategory) {
                return NextResponse.json(
                    {
                        message:
                            'Selected category was not found or is inactive',
                    },
                    { status: 404 }
                );
            }

            const { data, error } = await supabaseAdmin
                .from('subcategories')
                .insert({
                    category_id: category_id.trim(),
                    name: subcategoryName,
                    slug: subcategorySlug,
                    is_active: true,
                })
                .select()
                .single();

            if (error) {
                if (handleDatabaseError(error)) {
                    return NextResponse.json(
                        {
                            message: 'This subcategory already exists',
                        },
                        { status: 409 }
                    );
                }

                console.error('Subcategory POST error:', error);

                return NextResponse.json(
                    { message: 'Failed to create subcategory' },
                    { status: 500 }
                );
            }

            return NextResponse.json(
                {
                    message: 'Subcategory created successfully',
                    subcategory: data,
                },
                { status: 201 }
            );
        }

        return NextResponse.json(
            {
                message: 'Invalid type. Use category or subcategory',
            },
            { status: 400 }
        );

    } catch (error) {
        console.error('Categories POST error:', error);

        return NextResponse.json(
            { message: 'Internal server error' },
            { status: 500 }
        );
    }
}

// PATCH: Update category or subcategory
export async function PATCH(request: Request) {
    try {
        if (!isValidOrigin(request)) {
            return NextResponse.json(
                { message: 'Invalid request origin' },
                { status: 403 }
            );
        }

        const user = await getCurrentUser();

        if (!user) {
            return NextResponse.json(
                { message: 'Unauthorized' },
                { status: 401 }
            );
        }

        if (!allowedRoles.includes(user.role)) {
            return NextResponse.json(
                { message: 'Permission denied' },
                { status: 403 }
            );
        }

        const body = await readJsonBody(request);

        if (!body) {
            return NextResponse.json(
                { message: 'Invalid JSON request body' },
                { status: 400 }
            );
        }

        const { type, id, ...updates } = body;

        if (!hasValidText(id)) {
            return NextResponse.json(
                { message: 'ID is required' },
                { status: 400 }
            );
        }

        const updateData: Record<string, unknown> = {};

        if (type === 'category') {
            const allowedFields = [
                'name',
                'slug',
                'description',
                'is_active',
            ];

            for (const field of allowedFields) {
                if (
                    Object.prototype.hasOwnProperty.call(
                        updates,
                        field
                    )
                ) {
                    updateData[field] = updates[field];
                }
            }

            if (
                'name' in updateData &&
                !hasValidText(updateData.name)
            ) {
                return NextResponse.json(
                    { message: 'Invalid category name' },
                    { status: 400 }
                );
            }

            if ('name' in updateData) {
                updateData.name = (updateData.name as string).trim();

                if (!('slug' in updateData)) {
                    updateData.slug = createSlug(
                        updateData.name as string
                    );
                }
            }

            if ('slug' in updateData) {
                if (!hasValidText(updateData.slug)) {
                    return NextResponse.json(
                        { message: 'Invalid category slug' },
                        { status: 400 }
                    );
                }

                updateData.slug = createSlug(
                    updateData.slug as string
                );

                if (!updateData.slug) {
                    return NextResponse.json(
                        { message: 'Invalid category slug' },
                        { status: 400 }
                    );
                }
            }

            if (
                'description' in updateData &&
                updateData.description !== null &&
                typeof updateData.description !== 'string'
            ) {
                return NextResponse.json(
                    { message: 'Invalid description' },
                    { status: 400 }
                );
            }

            if ('description' in updateData) {
                updateData.description =
                    typeof updateData.description === 'string'
                        ? updateData.description.trim() || null
                        : null;
            }

        } else if (type === 'subcategory') {
            const allowedFields = [
                'name',
                'slug',
                'category_id',
                'is_active',
            ];

            for (const field of allowedFields) {
                if (
                    Object.prototype.hasOwnProperty.call(
                        updates,
                        field
                    )
                ) {
                    updateData[field] = updates[field];
                }
            }

            if (
                'name' in updateData &&
                !hasValidText(updateData.name)
            ) {
                return NextResponse.json(
                    { message: 'Invalid subcategory name' },
                    { status: 400 }
                );
            }

            if ('name' in updateData) {
                updateData.name = (updateData.name as string).trim();

                if (!('slug' in updateData)) {
                    updateData.slug = createSlug(
                        updateData.name as string
                    );
                }
            }

            if ('slug' in updateData) {
                if (!hasValidText(updateData.slug)) {
                    return NextResponse.json(
                        { message: 'Invalid subcategory slug' },
                        { status: 400 }
                    );
                }

                updateData.slug = createSlug(
                    updateData.slug as string
                );

                if (!updateData.slug) {
                    return NextResponse.json(
                        { message: 'Invalid subcategory slug' },
                        { status: 400 }
                    );
                }
            }

            if (
                'category_id' in updateData &&
                !hasValidText(updateData.category_id)
            ) {
                return NextResponse.json(
                    { message: 'Invalid category ID' },
                    { status: 400 }
                );
            }

            if ('category_id' in updateData) {
                updateData.category_id = (
                    updateData.category_id as string
                ).trim();
            }

        } else {
            return NextResponse.json(
                { message: 'Invalid type' },
                { status: 400 }
            );
        }

        if (
            'is_active' in updateData &&
            typeof updateData.is_active !== 'boolean'
        ) {
            return NextResponse.json(
                { message: 'Invalid active status' },
                { status: 400 }
            );
        }

        if (Object.keys(updateData).length === 0) {
            return NextResponse.json(
                { message: 'No valid fields provided' },
                { status: 400 }
            );
        }

        // Validate new parent category for subcategory
        if (
            type === 'subcategory' &&
            'category_id' in updateData
        ) {
            const { data: parentCategory, error: parentError } =
                await supabaseAdmin
                    .from('categories')
                    .select('id')
                    .eq('id', updateData.category_id)
                    .eq('is_active', true)
                    .maybeSingle();

            if (parentError) {
                console.error('Parent category lookup error:', parentError);

                return NextResponse.json(
                    { message: 'Unable to validate selected category' },
                    { status: 500 }
                );
            }

            if (!parentCategory) {
                return NextResponse.json(
                    {
                        message:
                            'Selected category was not found or is inactive',
                    },
                    { status: 404 }
                );
            }
        }

        updateData.updated_at = new Date().toISOString();

        const table =
            type === 'category' ? 'categories' : 'subcategories';

        const { data, error } = await supabaseAdmin
            .from(table)
            .update(updateData)
            .eq('id', id.trim())
            .select()
            .maybeSingle();

        if (error) {
            if (handleDatabaseError(error)) {
                return NextResponse.json(
                    {
                        message: 'This name or slug already exists',
                    },
                    { status: 409 }
                );
            }

            console.error('Categories PATCH error:', error);

            return NextResponse.json(
                { message: 'Failed to update record' },
                { status: 500 }
            );
        }

        if (!data) {
            return NextResponse.json(
                { message: 'Record not found' },
                { status: 404 }
            );
        }

        return NextResponse.json({
            message: 'Updated successfully',
            [type]: data,
        });

    } catch (error) {
        console.error('Categories PATCH error:', error);

        return NextResponse.json(
            { message: 'Internal server error' },
            { status: 500 }
        );
    }
}
