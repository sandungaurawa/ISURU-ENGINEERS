
import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth/session'
import { supabaseAdmin } from '@/lib/supabase/admin'

const BUCKET = 'category-images'
const MAX_FILE_SIZE = 5 * 1024 * 1024

const allowedRoles = ['admin', 'manager']

const allowedTypes: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
}

function isValidOrigin(request: Request) {
    const origin = request.headers.get('origin')
    const host = request.headers.get('host')

    if (!origin || !host) return false

    try {
        return new URL(origin).host === host
    } catch {
        return false
    }
}

function getTable(type: string) {
    if (type === 'category') return 'categories'
    if (type === 'subcategory') return 'subcategories'
    return null
}

// Upload or replace image
export async function POST(request: Request) {
    try {
        if (!isValidOrigin(request)) {
            return NextResponse.json(
                { message: 'Invalid request origin' },
                { status: 403 }
            )
        }

        const user = await getCurrentUser()

        if (!user) {
            return NextResponse.json(
                { message: 'Unauthorized' },
                { status: 401 }
            )
        }

        if (!allowedRoles.includes(user.role)) {
            return NextResponse.json(
                { message: 'Permission denied' },
                { status: 403 }
            )
        }

        const formData = await request.formData()

        const type = String(formData.get('type') || '')
        const id = String(formData.get('id') || '')
        const file = formData.get('file')

        const table = getTable(type)

        if (!table || !id) {
            return NextResponse.json(
                { message: 'Invalid type or ID' },
                { status: 400 }
            )
        }

        if (!(file instanceof File)) {
            return NextResponse.json(
                { message: 'Please select an image' },
                { status: 400 }
            )
        }

        if (!allowedTypes[file.type]) {
            return NextResponse.json(
                { message: 'Only JPG, PNG and WEBP images are allowed' },
                { status: 400 }
            )
        }

        if (file.size <= 0 || file.size > MAX_FILE_SIZE) {
            return NextResponse.json(
                { message: 'Image size must be less than 5 MB' },
                { status: 400 }
            )
        }

        const { data: record, error: recordError } = await supabaseAdmin
            .from(table)
            .select('id, image_path')
            .eq('id', id)
            .maybeSingle()

        if (recordError || !record) {
            return NextResponse.json(
                { message: 'Category or subcategory not found' },
                { status: 404 }
            )
        }

        const folder =
            type === 'category' ? 'categories' : 'subcategories'

        const extension = allowedTypes[file.type]
        const filePath = `${folder}/${id}/${crypto.randomUUID()}.${extension}`

        const { error: uploadError } = await supabaseAdmin.storage
            .from(BUCKET)
            .upload(filePath, await file.arrayBuffer(), {
                contentType: file.type,
                cacheControl: '3600',
                upsert: false,
            })

        if (uploadError) {
            console.error('Category image upload error:', uploadError)

            return NextResponse.json(
                { message: 'Failed to upload image' },
                { status: 500 }
            )
        }

        const { error: updateError } = await supabaseAdmin
            .from(table)
            .update({
                image_path: filePath,
                updated_at: new Date().toISOString(),
            })
            .eq('id', id)

        if (updateError) {
            console.error('Category image update error:', updateError)

            await supabaseAdmin.storage
                .from(BUCKET)
                .remove([filePath])

            return NextResponse.json(
                { message: 'Image uploaded but failed to update record' },
                { status: 500 }
            )
        }

        // Remove previous image after successful replacement
        if (record.image_path) {
            const oldPath = String(record.image_path)

            if (oldPath.startsWith(`${folder}/${id}/`)) {
                const { error: removeError } = await supabaseAdmin.storage
                    .from(BUCKET)
                    .remove([oldPath])

                if (removeError) {
                    console.error('Old image removal error:', removeError)
                }
            }
        }

        const { data: publicData } = supabaseAdmin.storage
            .from(BUCKET)
            .getPublicUrl(filePath)

        return NextResponse.json({
            message: 'Image uploaded successfully',
            image_path: filePath,
            image_url: publicData.publicUrl,
        })

    } catch (error) {
        console.error('Category image POST error:', error)

        return NextResponse.json(
            { message: 'Internal server error' },
            { status: 500 }
        )
    }
}

// Remove image
export async function DELETE(request: Request) {
    try {
        if (!isValidOrigin(request)) {
            return NextResponse.json(
                { message: 'Invalid request origin' },
                { status: 403 }
            )
        }

        const user = await getCurrentUser()

        if (!user) {
            return NextResponse.json(
                { message: 'Unauthorized' },
                { status: 401 }
            )
        }

        if (!allowedRoles.includes(user.role)) {
            return NextResponse.json(
                { message: 'Permission denied' },
                { status: 403 }
            )
        }

        const body = await request.json()

        const { type, id } = body

        const table = getTable(type)

        if (!table || typeof id !== 'string' || !id.trim()) {
            return NextResponse.json(
                { message: 'Invalid type or ID' },
                { status: 400 }
            )
        }

        const folder =
            type === 'category' ? 'categories' : 'subcategories'

        const { data: record, error: recordError } = await supabaseAdmin
            .from(table)
            .select('id, image_path')
            .eq('id', id)
            .maybeSingle()

        if (recordError || !record) {
            return NextResponse.json(
                { message: 'Record not found' },
                { status: 404 }
            )
        }

        if (!record.image_path) {
            return NextResponse.json({
                message: 'No image to remove',
            })
        }

        const oldPath = String(record.image_path)

        const { error: updateError } = await supabaseAdmin
            .from(table)
            .update({
                image_path: null,
                updated_at: new Date().toISOString(),
            })
            .eq('id', id)

        if (updateError) {
            console.error('Image removal update error:', updateError)

            return NextResponse.json(
                { message: 'Failed to remove image' },
                { status: 500 }
            )
        }

        if (oldPath.startsWith(`${folder}/${id}/`)) {
            const { error: storageError } = await supabaseAdmin.storage
                .from(BUCKET)
                .remove([oldPath])

            if (storageError) {
                console.error('Storage image removal error:', storageError)
            }
        }

        return NextResponse.json({
            message: 'Image removed successfully',
        })

    } catch (error) {
        console.error('Category image DELETE error:', error)

        return NextResponse.json(
            { message: 'Internal server error' },
            { status: 500 }
        )
    }
}
