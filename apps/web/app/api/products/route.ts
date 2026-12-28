import { NextResponse } from 'next/server';
import { purchaseSettings } from '@/lib/purchase';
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

function isValidNumber(value: unknown) {
    return (
        value === null ||
        value === undefined ||
        (typeof value === 'number' &&
            Number.isFinite(value) &&
            value >= 0)
    );
}

function isValidOptionalString(value: unknown) {
    return (
        value === null ||
        value === undefined ||
        typeof value === 'string'
    );
}

function isValidTrackingMethod(value: unknown): value is 'INDIVIDUAL' | 'BULK' {
    return value === 'INDIVIDUAL' || value === 'BULK';
}

// Validate category and subcategory relationship
async function validateCategorySelection(
    categoryId: unknown,
    subcategoryId: unknown
) {
    if (
        typeof categoryId !== 'string' ||
        !categoryId.trim()
    ) {
        return { error: 'Please select a material category.' };
    }

    const { data: category, error: categoryError } =
        await supabaseAdmin
            .from('categories')
            .select('id, name')
            .eq('id', categoryId)
            .eq('is_active', true)
            .maybeSingle();

    if (categoryError || !category) {
        return {
            error: 'Selected category was not found or is inactive.',
        };
    }

    if (
        subcategoryId === null ||
        subcategoryId === undefined ||
        subcategoryId === ''
    ) {
        return {
            category,
            subcategory: null,
        };
    }

    if (
        typeof subcategoryId !== 'string' ||
        !subcategoryId.trim()
    ) {
        return { error: 'Invalid subcategory selection.' };
    }

    const { data: subcategory, error: subcategoryError } =
        await supabaseAdmin
            .from('subcategories')
            .select('id, name, category_id')
            .eq('id', subcategoryId)
            .eq('category_id', categoryId)
            .eq('is_active', true)
            .maybeSingle();

    if (subcategoryError || !subcategory) {
        return {
            error: 'Selected subcategory does not belong to this category.',
        };
    }

    return {
        category,
        subcategory,
    };
}

// Validate selected Standard Material Size
async function validateStandardMaterialSize(
    standardSizeId: unknown,
    subcategoryId: unknown
) {
    if (
        standardSizeId === null ||
        standardSizeId === undefined ||
        standardSizeId === ''
    ) {
        return { standardSize: null };
    }

    if (
        typeof standardSizeId !== 'string' ||
        !standardSizeId.trim()
    ) {
        return { error: 'Invalid standard material size selection.' };
    }

    if (
        typeof subcategoryId !== 'string' ||
        !subcategoryId.trim()
    ) {
        return {
            error: 'Please select a subcategory before selecting a standard size.',
        };
    }

    const { data: standardSize, error } =
        await supabaseAdmin
            .from('standard_material_sizes')
            .select(
                'id, subcategory_id, size_name, width, height, diameter, thickness_mm, dimension_unit, length_value, length_unit'
            )
            .eq('id', standardSizeId)
            .eq('subcategory_id', subcategoryId)
            .eq('is_active', true)
            .maybeSingle();

    if (error || !standardSize) {
        return {
            error: 'Selected standard size was not found, is inactive, or does not belong to this subcategory.',
        };
    }

    return { standardSize };
}

// GET: Products + category names + standard size + actual inventory stock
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
            .from('products')
            .select('*')
            .order('name', { ascending: true });

        if (!includeInactive) {
            query = query.eq('is_active', true);
        }

        if (search) {
            const safeSearch = search.replace(/[,%()]/g, '');

            query = query.or(
                `name.ilike.%${safeSearch}%,sku.ilike.%${safeSearch}%,category.ilike.%${safeSearch}%`
            );
        }

        const { data, error } = await query;

        if (error) {
            console.error('Products GET error:', error);

            return NextResponse.json(
                { message: 'Failed to load products' },
                { status: 500 }
            );
        }

        const products = data || [];

        if (products.length === 0) {
            return NextResponse.json({ products: [] });
        }

        const productIds = products.map((product) => product.id);

        const categoryIds = [
            ...new Set(
                products
                    .map((product) => product.category_id)
                    .filter((id): id is string => Boolean(id))
            ),
        ];

        const subcategoryIds = [
            ...new Set(
                products
                    .map((product) => product.subcategory_id)
                    .filter((id): id is string => Boolean(id))
            ),
        ];

        const standardSizeIds = [
            ...new Set(
                products
                    .map((product) => product.standard_material_size_id)
                    .filter((id): id is string => Boolean(id))
            ),
        ];

        const [balanceResult, categoryResult, subcategoryResult, sizeResult] = await Promise.all([
            supabaseAdmin.from('inventory_balances').select('product_id, quantity').in('product_id', productIds),
            categoryIds.length ? supabaseAdmin.from('categories').select('id, name').in('id', categoryIds) : null,
            subcategoryIds.length ? supabaseAdmin.from('subcategories').select('id, name, image_path').in('id', subcategoryIds) : null,
            standardSizeIds.length ? supabaseAdmin.from('standard_material_sizes').select('id, size_name').in('id', standardSizeIds) : null,
        ]);

        const lookupError = balanceResult.error || categoryResult?.error ||
            subcategoryResult?.error || sizeResult?.error;
        if (lookupError) {
            console.error('Material lookup failed:', lookupError);
            return NextResponse.json({ message: 'Failed to load material details' }, { status: 500 });
        }

        const balances = balanceResult.data;
        const categories = categoryResult?.data ?? [];
        const subcategories = subcategoryResult?.data ?? [];
        const standardSizes = sizeResult?.data ?? [];

        const balanceMap = new Map(
            (balances || []).map((item) => [
                item.product_id,
                Number(item.quantity),
            ])
        );

        const categoryMap = new Map(
            categories.map((item) => [item.id, item.name])
        );

        const subcategoryMap = new Map(
            subcategories.map((item) => [item.id, item.name])
        );

        const subcategoryImageMap = new Map(
            subcategories.map((item) => [
                item.id,
                item.image_path
                    ? supabaseAdmin.storage
                          .from('category-images')
                          .getPublicUrl(item.image_path).data.publicUrl
                    : null,
            ])
        );

        const standardSizeMap = new Map(
            standardSizes.map((item) => [item.id, item.size_name])
        );

        const enrichedProducts = products.map((product) => ({
            ...product,

            current_stock: balanceMap.get(product.id) ?? 0,

            category_name: product.category_id
                ? categoryMap.get(product.category_id) ||
                  product.category ||
                  null
                : product.category || null,

            subcategory_name: product.subcategory_id
                ? subcategoryMap.get(product.subcategory_id) || null
                : null,

            subcategory_image_url: product.subcategory_id
                ? subcategoryImageMap.get(product.subcategory_id) || null
                : null,

            standard_size_name: product.standard_material_size_id
                ? standardSizeMap.get(
                      product.standard_material_size_id
                  ) || null
                : null,
        }));

        return NextResponse.json({
            products: enrichedProducts,
        });
    } catch (error) {
        console.error('Products GET error:', error);

        return NextResponse.json(
            { message: 'Internal server error' },
            { status: 500 }
        );
    }
}

// POST: Create a new material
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
                {
                    message:
                        'You do not have permission to create materials',
                },
                { status: 403 }
            );
        }

        const body = await request.json();

        const {
            sku,
            name,
            description,
            category_id,
            subcategory_id,
            standard_material_size_id,
            tracking_method,
            unit,
            thickness_mm,
            width,
            height,
            diameter,
            length,
            length_unit,
            dimension_unit,
            cost_price,
            selling_price,
            reorder_level,
        } = body;

        if (
            typeof sku !== 'string' ||
            !sku.trim() ||
            typeof name !== 'string' ||
            !name.trim() ||
            typeof unit !== 'string' ||
            !unit.trim()
        ) {
            return NextResponse.json(
                {
                    message:
                        'Material code, name and unit are required.',
                },
                { status: 400 }
            );
        }

        if (!isValidOptionalString(description)) {
            return NextResponse.json(
                { message: 'Invalid description' },
                { status: 400 }
            );
        }

        const selectedTrackingMethod =
            tracking_method === undefined ? 'BULK' : tracking_method;

        if (!isValidTrackingMethod(selectedTrackingMethod)) {
            return NextResponse.json(
                { message: 'Invalid tracking method. Use INDIVIDUAL or BULK.' },
                { status: 400 }
            );
        }

        if (!isValidOptionalString(length_unit)) {
            return NextResponse.json(
                { message: 'Invalid length unit' },
                { status: 400 }
            );
        }

        if (
            dimension_unit !== undefined &&
            (typeof dimension_unit !== 'string' ||
                !dimension_unit.trim())
        ) {
            return NextResponse.json(
                { message: 'Invalid dimension unit' },
                { status: 400 }
            );
        }

        const numericFields = [
            thickness_mm,
            width,
            height,
            diameter,
            length,
            cost_price,
            selling_price,
            reorder_level,
        ];

        if (!numericFields.every(isValidNumber)) {
            return NextResponse.json(
                { message: 'Invalid numeric value' },
                { status: 400 }
            );
        }

        const selection = await validateCategorySelection(
            category_id,
            subcategory_id
        );

        if ('error' in selection) {
            return NextResponse.json(
                { message: selection.error },
                { status: 400 }
            );
        }

        const sizeSelection = await validateStandardMaterialSize(
            standard_material_size_id,
            selection.subcategory?.id
        );

        if ('error' in sizeSelection) {
            return NextResponse.json(
                { message: sizeSelection.error },
                { status: 400 }
            );
        }

        const standardSize = sizeSelection.standardSize;

        const purchase = body.purchase_unit ? purchaseSettings(body) : null;
        if (body.purchase_unit && !purchase) {
            return NextResponse.json({ message: 'Check purchase unit, quantity and price.' }, { status: 400 });
        }
        const productData = {
            sku: sku.trim(),
            name: name.trim(),

            description:
                typeof description === 'string'
                    ? description.trim() || null
                    : null,

            category: selection.category.name,
            category_id: selection.category.id,
            subcategory_id: selection.subcategory?.id || null,

            standard_material_size_id: standardSize?.id || null,
            tracking_method: selectedTrackingMethod,

            unit: unit.trim(),

            thickness_mm:
                standardSize?.thickness_mm ?? thickness_mm ?? null,

            width: standardSize?.width ?? width ?? null,
            height: standardSize?.height ?? height ?? null,
            diameter: standardSize?.diameter ?? diameter ?? null,

            // Length and its unit are stored separately.
            length: standardSize?.length_value ?? length ?? null,

            length_unit: standardSize?.length_value != null
                ? standardSize.length_unit
                : length_unit ?? null,

            dimension_unit:
                standardSize?.dimension_unit ||
                dimension_unit ||
                'inch',

            cost_price: cost_price ?? 0,
            ...purchase,
            selling_price: selling_price ?? 0,
            reorder_level: reorder_level ?? 0,

            is_active: true,
            updated_at: new Date().toISOString(),
        };

        const { data, error } = await supabaseAdmin
            .from('products')
            .insert(productData)
            .setHeader('x-workshop-actor', user.id)
            .select()
            .single();

        if (error) {
            if (purchase && error.code === 'PGRST204') {
                return NextResponse.json({ message: 'Apply the purchase units SQL migration first.' }, { status: 503 });
            }
            if (error.code === '23505') {
                return NextResponse.json(
                    {
                        message:
                            'This material code already exists.',
                    },
                    { status: 409 }
                );
            }

            console.error('Products POST error:', error);

            return NextResponse.json(
                { message: 'Failed to create material' },
                { status: 500 }
            );
        }

        return NextResponse.json(
            {
                message: 'Material created successfully.',
                product: data,
            },
            { status: 201 }
        );
    } catch (error) {
        console.error('Products POST error:', error);

        return NextResponse.json(
            { message: 'Internal server error' },
            { status: 500 }
        );
    }
}

// PATCH: Update material details or status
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
                {
                    message:
                        'You do not have permission to update materials',
                },
                { status: 403 }
            );
        }

        const body = await request.json();
        const { id, ...updates } = body;

        if (typeof id !== 'string' || !id.trim()) {
            return NextResponse.json(
                { message: 'Material ID is required' },
                { status: 400 }
            );
        }

        const allowedFields = [
            'sku',
            'name',
            'description',
            'category_id',
            'subcategory_id',
            'standard_material_size_id',
            'tracking_method',
            'unit',
            'thickness_mm',
            'width',
            'height',
            'diameter',
            'length',
            'length_unit',
            'dimension_unit',
            'cost_price',
            'selling_price',
            'reorder_level',
            'is_active',
        ];

        const updateData: Record<string, unknown> = {};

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

        if (Object.keys(updateData).length === 0) {
            return NextResponse.json(
                { message: 'No valid fields provided' },
                { status: 400 }
            );
        }

        if (
            'sku' in updateData &&
            (typeof updateData.sku !== 'string' ||
                !updateData.sku.trim())
        ) {
            return NextResponse.json(
                { message: 'Invalid material code' },
                { status: 400 }
            );
        }

        if (
            'name' in updateData &&
            (typeof updateData.name !== 'string' ||
                !updateData.name.trim())
        ) {
            return NextResponse.json(
                { message: 'Invalid material name' },
                { status: 400 }
            );
        }

        if (
            'tracking_method' in updateData &&
            !isValidTrackingMethod(updateData.tracking_method)
        ) {
            return NextResponse.json(
                { message: 'Invalid tracking method. Use INDIVIDUAL or BULK.' },
                { status: 400 }
            );
        }

        if (
            'unit' in updateData &&
            (typeof updateData.unit !== 'string' ||
                !updateData.unit.trim())
        ) {
            return NextResponse.json(
                { message: 'Invalid unit' },
                { status: 400 }
            );
        }

        if (
            'length_unit' in updateData &&
            !isValidOptionalString(updateData.length_unit)
        ) {
            return NextResponse.json(
                { message: 'Invalid length unit' },
                { status: 400 }
            );
        }

        if (
            'description' in updateData &&
            !isValidOptionalString(updateData.description)
        ) {
            return NextResponse.json(
                { message: 'Invalid description' },
                { status: 400 }
            );
        }

        if (
            'dimension_unit' in updateData &&
            (typeof updateData.dimension_unit !== 'string' ||
                !updateData.dimension_unit.trim())
        ) {
            return NextResponse.json(
                { message: 'Invalid dimension unit' },
                { status: 400 }
            );
        }

        if (
            'is_active' in updateData &&
            typeof updateData.is_active !== 'boolean'
        ) {
            return NextResponse.json(
                { message: 'Invalid material status' },
                { status: 400 }
            );
        }

        const numericKeys = [
            'thickness_mm',
            'width',
            'height',
            'diameter',
            'length',
            'cost_price',
            'selling_price',
            'reorder_level',
        ];

        for (const key of numericKeys) {
            if (
                key in updateData &&
                !isValidNumber(updateData[key])
            ) {
                return NextResponse.json(
                    { message: `Invalid value for ${key}` },
                    { status: 400 }
                );
            }
        }

        // Load existing product when category or size selection changes.
        const needsExistingProduct =
            'category_id' in updateData ||
            'subcategory_id' in updateData ||
            'standard_material_size_id' in updateData;

        let existingProduct: {
            category_id: string | null;
            subcategory_id: string | null;
            standard_material_size_id: string | null;
        } | null = null;

        if (needsExistingProduct) {
            const { data, error } = await supabaseAdmin
                .from('products')
                .select(
                    'category_id, subcategory_id, standard_material_size_id'
                )
                .eq('id', id)
                .maybeSingle();

            if (error || !data) {
                return NextResponse.json(
                    { message: 'Material not found' },
                    { status: 404 }
                );
            }

            existingProduct = data;
        }

        // Validate category/subcategory when either one changes.
        if (
            'category_id' in updateData ||
            'subcategory_id' in updateData
        ) {
            const categoryId =
                Object.prototype.hasOwnProperty.call(
                    updateData,
                    'category_id'
                )
                    ? updateData.category_id
                    : existingProduct?.category_id;

            let subcategoryId: unknown;

            if (
                Object.prototype.hasOwnProperty.call(
                    updateData,
                    'subcategory_id'
                )
            ) {
                subcategoryId = updateData.subcategory_id;
            } else if ('category_id' in updateData) {
                subcategoryId = null;
            } else {
                subcategoryId = existingProduct?.subcategory_id;
            }

            const selection = await validateCategorySelection(
                categoryId,
                subcategoryId
            );

            if ('error' in selection) {
                return NextResponse.json(
                    { message: selection.error },
                    { status: 400 }
                );
            }

            updateData.category_id = selection.category.id;
            updateData.subcategory_id =
                selection.subcategory?.id || null;

            updateData.category = selection.category.name;
        }

        // Determine the final subcategory for size validation.
        const finalSubcategoryId =
            'subcategory_id' in updateData
                ? updateData.subcategory_id
                : existingProduct?.subcategory_id;

        const categoryChanged =
            'category_id' in updateData ||
            'subcategory_id' in updateData;

        if ('standard_material_size_id' in updateData) {
            const sizeSelection =
                await validateStandardMaterialSize(
                    updateData.standard_material_size_id,
                    finalSubcategoryId
                );

            if ('error' in sizeSelection) {
                return NextResponse.json(
                    { message: sizeSelection.error },
                    { status: 400 }
                );
            }

            const standardSize = sizeSelection.standardSize;

            updateData.standard_material_size_id =
                standardSize?.id || null;

            if (standardSize) {
                updateData.thickness_mm =
                    standardSize.thickness_mm ?? null;

                updateData.width = standardSize.width ?? null;
                updateData.height = standardSize.height ?? null;
                updateData.diameter = standardSize.diameter ?? null;

                if (standardSize.length_value != null) {
                    updateData.length = standardSize.length_value;
                    updateData.length_unit = standardSize.length_unit;
                }

                updateData.dimension_unit =
                    standardSize.dimension_unit;
            }
        } else if (categoryChanged) {
            updateData.standard_material_size_id = null;
        }

        // Trim text values before saving.
        if (typeof updateData.sku === 'string') {
            updateData.sku = updateData.sku.trim();
        }

        if (typeof updateData.name === 'string') {
            updateData.name = updateData.name.trim();
        }

        if (typeof updateData.unit === 'string') {
            updateData.unit = updateData.unit.trim();
        }

        if (typeof updateData.length_unit === 'string') {
            updateData.length_unit =
                updateData.length_unit.trim() || null;
        }

        if (typeof updateData.description === 'string') {
            updateData.description =
                updateData.description.trim() || null;
        }

        if ('purchase_unit' in updates) {
            const purchase = updates.purchase_unit === null
                ? { purchase_unit: null, units_per_purchase: 1, purchase_price: null }
                : purchaseSettings(updates);
            if (!purchase) {
                return NextResponse.json({ message: 'Check purchase unit, quantity and price.' }, { status: 400 });
            }
            Object.assign(updateData, purchase);
        }
        updateData.updated_at = new Date().toISOString();

        const { data, error } = await supabaseAdmin
            .from('products')
            .update(updateData)
            .setHeader('x-workshop-actor', user.id)
            .eq('id', id)
            .select()
            .single();

        if (error) {
            if ('purchase_unit' in updateData && error.code === 'PGRST204') {
                return NextResponse.json({ message: 'Apply the purchase units SQL migration first.' }, { status: 503 });
            }
            if (error.code === '23505') {
                return NextResponse.json(
                    {
                        message:
                            'This material code already exists.',
                    },
                    { status: 409 }
                );
            }

            console.error('Products PATCH error:', error);

            return NextResponse.json(
                { message: 'Failed to update material' },
                { status: 500 }
            );
        }

        return NextResponse.json({
            message: 'Material updated successfully.',
            product: data,
        });
    } catch (error) {
        console.error('Products PATCH error:', error);

        return NextResponse.json(
            { message: 'Internal server error' },
            { status: 500 }
        );
    }
}
