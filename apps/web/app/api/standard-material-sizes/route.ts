
import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth/session';
import { supabaseAdmin } from '@/lib/supabase/admin';

const allowedRoles = ['admin', 'manager'];

type SizePayload = {
    id?: string;
    subcategory_id?: string;
    size_name?: string;
    suggested_sku?: string | null;
    width?: number | null;
    height?: number | null;
    diameter?: number | null;
    thickness_mm?: number | null;
    dimension_unit?: string;
    length_value?: number | null;
    length_unit?: string;
    cross_sectional_area_mm2?: number | null;
    core_count?: number | null;
    capacity_value?: number | null;
    capacity_unit?: string | null;
    specification?: string | null;
    sort_order?: number;
    is_active?: boolean;
};

const dimensionUnits = ['inch', 'mm', 'cm', 'feet'];
const lengthUnits = ['mm', 'cm', 'inch', 'feet', 'm'];
const capacityUnits = ['ml', 'L', 'gallon'];

function isValidOrigin(request: NextRequest) {
    const origin = request.headers.get('origin');
    const host = request.headers.get('host');

    if (!origin || !host) return false;

    try {
        return new URL(origin).host === host;
    } catch {
        return false;
    }
}

function isValidNumber(value: unknown) {
    return (
        value === null ||
        value === undefined ||
        (
            typeof value === 'number' &&
            Number.isFinite(value) &&
            value >= 0
        )
    );
}

function isValidInteger(value: unknown) {
    return (
        value === null ||
        value === undefined ||
        (
            typeof value === 'number' &&
            Number.isInteger(value) &&
            value >= 0
        )
    );
}

function validatePayload(data: SizePayload) {
    const numericFields = [
        data.width,
        data.height,
        data.diameter,
        data.thickness_mm,
        data.length_value,
        data.cross_sectional_area_mm2,
        data.capacity_value,
    ];

    if (!numericFields.every(isValidNumber)) {
        return 'All measurements must be valid non-negative numbers.';
    }

    if (!isValidInteger(data.core_count)) {
        return 'Core count must be a non-negative whole number.';
    }

    if (
        data.suggested_sku !== undefined &&
        data.suggested_sku !== null &&
        (
            typeof data.suggested_sku !== 'string' ||
            data.suggested_sku.trim().length > 100
        )
    ) {
        return 'Suggested SKU must not exceed 100 characters.';
    }

    if (
        data.dimension_unit !== undefined &&
        !dimensionUnits.includes(data.dimension_unit)
    ) {
        return 'Invalid dimension unit.';
    }

    if (
        data.length_unit !== undefined &&
        !lengthUnits.includes(data.length_unit)
    ) {
        return 'Invalid length unit.';
    }

    if (
        data.capacity_unit !== undefined &&
        data.capacity_unit !== null &&
        !capacityUnits.includes(data.capacity_unit)
    ) {
        return 'Invalid capacity unit.';
    }

    if (
        data.specification !== undefined &&
        data.specification !== null &&
        (
            typeof data.specification !== 'string' ||
            data.specification.length > 1000
        )
    ) {
        return 'Specification must not exceed 1000 characters.';
    }

    if (
        data.sort_order !== undefined &&
        (
            !Number.isInteger(data.sort_order) ||
            data.sort_order < 0
        )
    ) {
        return 'Invalid sort order.';
    }

    if (
        data.is_active !== undefined &&
        typeof data.is_active !== 'boolean'
    ) {
        return 'Invalid active status.';
    }

    return null;
}

async function validateSubcategory(subcategoryId: string) {
    const { data: subcategory, error } = await supabaseAdmin
        .from('subcategories')
        .select('id, is_active, category_id')
        .eq('id', subcategoryId)
        .maybeSingle();

    if (error || !subcategory || !subcategory.is_active) {
        return false;
    }

    const { data: category, error: categoryError } = await supabaseAdmin
        .from('categories')
        .select('id, is_active')
        .eq('id', subcategory.category_id)
        .maybeSingle();

    return !categoryError && !!category && category.is_active;
}

// GET: List standard material sizes
export async function GET(request: NextRequest) {
    try {
        const user = await getCurrentUser();

        if (!user) {
            return NextResponse.json(
                { message: 'Unauthorized' },
                { status: 401 }
            );
        }

        const { searchParams } = new URL(request.url);

        const subcategoryId = searchParams.get('subcategory_id');
        const includeInactive =
            searchParams.get('include_inactive') === 'true';

        if (
            includeInactive &&
            !allowedRoles.includes(user.role)
        ) {
            return NextResponse.json(
                { message: 'Permission denied' },
                { status: 403 }
            );
        }

        let query = supabaseAdmin
            .from('standard_material_sizes')
            .select('*')
            .order('sort_order', { ascending: true })
            .order('size_name', { ascending: true });

        if (subcategoryId) {
            query = query.eq('subcategory_id', subcategoryId);
        }

        if (!includeInactive) {
            query = query.eq('is_active', true);
        }

        const { data, error } = await query;

        if (error) {
            console.error('Standard sizes GET error:', error);

            return NextResponse.json(
                { message: 'Failed to load standard material sizes' },
                { status: 500 }
            );
        }

        return NextResponse.json({
            sizes: data ?? [],
        });
    } catch (error) {
        console.error('Standard sizes GET error:', error);

        return NextResponse.json(
            { message: 'Internal server error' },
            { status: 500 }
        );
    }
}

// POST: Create standard material size
export async function POST(request: NextRequest) {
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

        const body: SizePayload = await request.json();

        const subcategoryId = body.subcategory_id;
        const sizeName = body.size_name?.trim();

        if (!subcategoryId || !sizeName) {
            return NextResponse.json(
                {
                    message: 'Subcategory and size name are required.',
                },
                { status: 400 }
            );
        }

        if (sizeName.length > 150) {
            return NextResponse.json(
                {
                    message: 'Size name must not exceed 150 characters.',
                },
                { status: 400 }
            );
        }

        const validationError = validatePayload(body);

        if (validationError) {
            return NextResponse.json(
                { message: validationError },
                { status: 400 }
            );
        }

        const validSubcategory =
            await validateSubcategory(subcategoryId);

        if (!validSubcategory) {
            return NextResponse.json(
                {
                    message: 'Invalid or inactive subcategory.',
                },
                { status: 400 }
            );
        }

        const { data, error } = await supabaseAdmin
            .from('standard_material_sizes')
            .insert({
                subcategory_id: subcategoryId,
                size_name: sizeName,

                suggested_sku:
                    body.suggested_sku?.trim() || null,

                width: body.width ?? null,
                height: body.height ?? null,
                diameter: body.diameter ?? null,
                thickness_mm: body.thickness_mm ?? null,
                dimension_unit: body.dimension_unit || 'inch',

                length_value: body.length_value ?? null,
                length_unit: body.length_unit || 'mm',

                cross_sectional_area_mm2:
                    body.cross_sectional_area_mm2 ?? null,

                core_count: body.core_count ?? null,

                capacity_value: body.capacity_value ?? null,
                capacity_unit: body.capacity_unit ?? null,

                specification:
                    body.specification?.trim() || null,

                sort_order: body.sort_order ?? 0,
                is_active: true,
            })
            .select()
            .single();

        if (error) {
            if (error.code === '23505') {
                return NextResponse.json(
                    {
                        message:
                            'This size already exists for this subcategory.',
                    },
                    { status: 409 }
                );
            }

            console.error('Standard sizes POST error:', error);

            return NextResponse.json(
                { message: 'Failed to create standard size.' },
                { status: 500 }
            );
        }

        return NextResponse.json(
            {
                message: 'Standard size created successfully.',
                size: data,
            },
            { status: 201 }
        );
    } catch (error) {
        console.error('Standard sizes POST error:', error);

        return NextResponse.json(
            { message: 'Internal server error' },
            { status: 500 }
        );
    }
}

// PATCH: Edit / activate / deactivate standard material size
export async function PATCH(request: NextRequest) {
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

        const body: SizePayload = await request.json();

        if (!body.id) {
            return NextResponse.json(
                { message: 'Size ID is required.' },
                { status: 400 }
            );
        }

        const validationError = validatePayload(body);

        if (validationError) {
            return NextResponse.json(
                { message: validationError },
                { status: 400 }
            );
        }

        const { data: existing, error: existingError } =
            await supabaseAdmin
                .from('standard_material_sizes')
                .select('*')
                .eq('id', body.id)
                .maybeSingle();

        if (existingError || !existing) {
            return NextResponse.json(
                { message: 'Standard size not found.' },
                { status: 404 }
            );
        }

        if (body.subcategory_id !== undefined) {
            const valid = await validateSubcategory(
                body.subcategory_id
            );

            if (!valid) {
                return NextResponse.json(
                    {
                        message: 'Invalid or inactive subcategory.',
                    },
                    { status: 400 }
                );
            }
        }

        if (
            body.size_name !== undefined &&
            (
                !body.size_name.trim() ||
                body.size_name.trim().length > 150
            )
        ) {
            return NextResponse.json(
                {
                    message:
                        'Enter a valid size name (maximum 150 characters).',
                },
                { status: 400 }
            );
        }

        const updates: Record<string, unknown> = {};

        if (body.size_name !== undefined) {
            updates.size_name = body.size_name.trim();
        }

        if (body.subcategory_id !== undefined) {
            updates.subcategory_id = body.subcategory_id;
        }

        if (body.suggested_sku !== undefined) {
            updates.suggested_sku =
                body.suggested_sku?.trim() || null;
        }

        const measurementFields = [
            'width',
            'height',
            'diameter',
            'thickness_mm',
            'length_value',
            'length_unit',
            'cross_sectional_area_mm2',
            'core_count',
            'capacity_value',
            'capacity_unit',
            'specification',
            'dimension_unit',
            'sort_order',
            'is_active',
        ] as const;

        for (const field of measurementFields) {
            if (body[field] !== undefined) {
                updates[field] = body[field];
            }
        }

        if (Object.keys(updates).length === 0) {
            return NextResponse.json(
                { message: 'No changes provided.' },
                { status: 400 }
            );
        }

        updates.updated_at = new Date().toISOString();

        const { data, error } = await supabaseAdmin
            .from('standard_material_sizes')
            .update(updates)
            .eq('id', body.id)
            .select()
            .single();

        if (error) {
            if (error.code === '23505') {
                return NextResponse.json(
                    {
                        message:
                            'This size already exists for this subcategory.',
                    },
                    { status: 409 }
                );
            }

            console.error('Standard sizes PATCH error:', error);

            return NextResponse.json(
                { message: 'Failed to update standard size.' },
                { status: 500 }
            );
        }

        return NextResponse.json({
            message: 'Standard size updated successfully.',
            size: data,
        });
    } catch (error) {
        console.error('Standard sizes PATCH error:', error);

        return NextResponse.json(
            { message: 'Internal server error' },
            { status: 500 }
        );
    }
}
