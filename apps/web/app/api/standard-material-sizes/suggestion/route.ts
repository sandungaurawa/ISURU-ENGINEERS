import { getCurrentUser } from '@/lib/auth/session';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { nextMaterialCode } from '@/lib/materialCode';

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user || !['admin', 'manager'].includes(user.role)) {
    return Response.json({ error: 'Permission denied' }, { status: 403 });
  }
  const id = new URL(request.url).searchParams.get('subcategory_id');
  if (!id) return Response.json({ error: 'Select a subcategory.' }, { status: 400 });
  try {
    // Include inactive records so their codes stay reserved.
    async function codes(products: boolean) {
      const rows: { code: string; local: boolean }[] = [];
      for (;;) {
        const query = products
          ? supabaseAdmin.from('products').select('sku').not('sku', 'is', null)
          : supabaseAdmin
              .from('standard_material_sizes')
              .select('subcategory_id,suggested_sku')
              .not('suggested_sku', 'is', null);
        const { data, error } = await query.order('id').range(rows.length, rows.length + 499);
        if (error || !data) throw Error();
        for (const row of data) {
          rows.push(
            'sku' in row
              ? { code: row.sku, local: false }
              : { code: row.suggested_sku, local: row.subcategory_id === id },
          );
        }
        if (data.length < 500) return rows;
      }
    }
    const [sub, sizes, products] = await Promise.all([
      supabaseAdmin.from('subcategories').select('name').eq('id', id).single(),
      codes(false),
      codes(true),
    ]);
    if (!sub.data) throw Error();
    return Response.json(
      { code: nextMaterialCode(sub.data.name, [...sizes, ...products]) },
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch {
    return Response.json({ error: 'Unable to suggest a code.' }, { status: 500 });
  }
}
