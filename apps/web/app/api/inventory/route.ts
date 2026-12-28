import { connection, NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { supabaseAdmin } from '@/lib/supabase/admin'
import { formatLength } from '@/lib/length'

const managerRoles = ['admin', 'manager']

export async function GET(request: NextRequest) {
  await connection()

  try {
    const user = await getCurrentUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const searchParams = request.nextUrl.searchParams
    const search = searchParams.get('search')?.trim() ?? ''
    const includeInactive = searchParams.get('include_inactive') === 'true'

    if (includeInactive && !managerRoles.includes(user.role)) {
      return NextResponse.json(
        { error: 'You do not have permission to view inactive materials.' },
        { status: 403 }
      )
    }

    const canViewPrices = managerRoles.includes(user.role)
    let query = supabaseAdmin
      .from('products')
      .select(
        'id, sku, name, category, category_id, subcategory_id, standard_material_size_id, width, height, diameter, thickness_mm, dimension_unit, length, length_unit, unit, tracking_method, reorder_level, is_active, cost_price, selling_price'
      )
      .order('name', { ascending: true })
      .limit(500)

    if (!includeInactive) {
      query = query.eq('is_active', true)
    }

    const safeSearch = search.replace(/[,%()\\]/g, '').trim()
    if (safeSearch) {
      query = query.or(
        `name.ilike.%${safeSearch}%,sku.ilike.%${safeSearch}%,category.ilike.%${safeSearch}%`
      )
    }

    const { data: products, error: productsError } = await query
    if (productsError) {
      console.error('Inventory GET materials error:', productsError)
      return NextResponse.json(
        { error: 'Failed to load inventory materials.' },
        { status: 500 }
      )
    }

    if (!products?.length) {
      return NextResponse.json({ materials: [] })
    }

    const subcategoryIds = [
      ...new Set(
        products
          .map((product) => product.subcategory_id)
          .filter((id): id is string => Boolean(id))
      ),
    ]
    const subcategoryById = new Map<
      string,
      { name: string; image_path: string | null }
    >()
    if (subcategoryIds.length) {
      const { data: subcategories, error: subcategoryError } =
        await supabaseAdmin
          .from('subcategories')
          .select('id, name, image_path')
          .in('id', subcategoryIds)
      if (subcategoryError) {
        console.error('Inventory GET subcategories error:', subcategoryError)
        return NextResponse.json(
          { error: 'Failed to load material subcategories.' },
          { status: 500 }
        )
      }
      for (const subcategory of subcategories ?? []) {
        subcategoryById.set(subcategory.id, subcategory)
      }
    }

    const standardSizeIds = [
      ...new Set(
        products
          .map((product) => product.standard_material_size_id)
          .filter((id): id is string => Boolean(id))
      ),
    ]
    const standardSizeById = new Map<
      string,
      {
        size_name: string
        width: number | null
        height: number | null
        diameter: number | null
        thickness_mm: number | null
        dimension_unit: string
        length_value: number | null
        length_unit: string | null
      }
    >()
    if (standardSizeIds.length) {
      const { data: standardSizes, error: standardSizeError } =
        await supabaseAdmin
          .from('standard_material_sizes')
          .select(
            'id, size_name, width, height, diameter, thickness_mm, dimension_unit, length_value, length_unit'
          )
          .in('id', standardSizeIds)
      if (standardSizeError) {
        console.error('Inventory GET standard sizes error:', standardSizeError)
        return NextResponse.json(
          { error: 'Failed to load standard material sizes.' },
          { status: 500 }
        )
      }
      for (const size of standardSizes ?? []) {
        standardSizeById.set(size.id, size)
      }
    }

    const racks=new Map<string,string>()
    if(searchParams.get('racks')==='true'){
      const result=await supabaseAdmin.from('products').select('id,stock_rack').in('id',products.map(p=>p.id)).not('stock_rack','is',null)
      for(const p of result.data??[])racks.set(p.id,p.stock_rack)
    }
    const { data: balances, error: balancesError } = await supabaseAdmin
      .from('inventory_balances')
      .select('product_id, quantity')
      .in(
        'product_id',
        products.map((product) => product.id)
      )

    if (balancesError) {
      console.error('Inventory GET balances error:', balancesError)
      return NextResponse.json(
        { error: 'Failed to load inventory balances.' },
        { status: 500 }
      )
    }

    const balanceByProduct = new Map(
      (balances ?? []).map((balance) => [
        balance.product_id,
        Number(balance.quantity),
      ])
    )

    return NextResponse.json({
      materials: products.map((product) => {
        const {
          cost_price: costPrice,
          selling_price: sellingPrice,
          ...visibleProduct
        } = product
        const subcategory = product.subcategory_id
          ? subcategoryById.get(product.subcategory_id)
          : undefined
        const standardSize = product.standard_material_size_id
          ? standardSizeById.get(product.standard_material_size_id)
          : undefined
        const dimensionUnit = standardSize?.dimension_unit || product.dimension_unit || 'inch'
        const formatDimension = (value: number) => {
          const suffix: Record<string, string> = {
            inch: '″',
            mm: ' mm',
            cm: ' cm',
            feet: ' ft',
          }
          return `${value}${suffix[dimensionUnit] ?? ` ${dimensionUnit}`}`
        }
        const width = standardSize?.width ?? product.width
        const height = standardSize?.height ?? product.height
        const diameter = standardSize?.diameter ?? product.diameter
        const crossSection =
          diameter != null
            ? `Ø${formatDimension(diameter)}`
            : [width, height]
                .filter((value): value is number => value != null)
                .map(formatDimension)
                .join(' × ') || null
        const thickness = standardSize?.thickness_mm ?? product.thickness_mm
        const length = standardSize?.length_value ?? product.length
        const lengthUnit = standardSize?.length_unit || product.length_unit || dimensionUnit
        const dimensions: [string, string][] = []
        if (diameter != null && crossSection) {
          dimensions.push(['Diameter', crossSection])
        } else {
          if (width != null) dimensions.push(['Width', formatDimension(width)])
          if (height != null) dimensions.push(['Height', formatDimension(height)])
        }
        if (thickness != null) dimensions.push(['Thickness', `${thickness} mm`])
        if (length != null) dimensions.push(['Length', formatLength(length, lengthUnit)])

        return {
          ...visibleProduct,
          rack: racks.get(product.id),
          current_stock: balanceByProduct.get(product.id) ?? 0,
          subcategory_name: subcategory?.name ?? null,
          subcategory_image_url: subcategory?.image_path
            ? supabaseAdmin.storage
                .from('category-images')
                .getPublicUrl(subcategory.image_path).data.publicUrl
            : null,
          size_details:
            dimensions.map(([label, value]) => `${label} ${value}`).join(' · ') ||
            standardSize?.size_name ||
            null,
          ...(canViewPrices
            ? {
                cost_price: costPrice,
                selling_price: sellingPrice,
              }
            : {}),
        }
      }),
    })
  } catch (error) {
    console.error('Inventory GET error:', error)
    return NextResponse.json(
      { error: 'Unable to load inventory.' },
      { status: 500 }
    )
  }
}
