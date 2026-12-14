
import { NextResponse } from 'next/server';
import { randomUUID } from 'crypto';
import { getCurrentUser } from '@/lib/auth/session';
import { supabaseAdmin } from '@/lib/supabase/admin';

const BUCKET_NAME = 'category-images';
const MAX_FILE_SIZE = 5 * 1024 * 1024;

const ALLOWED_TYPES = [
    'image/jpeg',
    'image/png',
    'image/webp',
];

const EXTENSION_MAP: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
};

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

// Validate actual image file signature
function isValidImageSignature(
    fileType: string,
    buffer: Buffer
): boolean {
    if (fileType === 'image/jpeg') {
        return (
            buffer.length >= 3 &&
            buffer[0] === 0xff &&
            buffer[1] === 0xd8 &&
            buffer[2] === 0xff
        );
    }

    if (fileType === 'image/png') {
        const pngSignature = Buffer.from([
            0x89, 0x50, 0x4e, 0x47,
            0x0d, 0x0a, 0x1a, 0x0a,
        ]);

        return (
            buffer.length >= 8 &&
            buffer.subarray(0, 8).equals(pngSignature)
        );
    }

    if (fileType === 'image/webp') {
        return (
            buffer.length >= 12 &&
            buffer.toString('ascii', 0, 4) === 'RIFF' &&
            buffer.toString('ascii', 8, 12) === 'WEBP'
        );
    }

    return false;
}

async function removeStorageFile(filePath: string) {
    const { error } = await supabaseAdmin.storage
        .from(BUCKET_NAME)
        .remove([filePath]);

    if (error) {
        console.error('Storage image deletion failed:', {
            filePath,
            error: error.message,
        });

        return false;
    }

    return true;
}

export async function POST(request: Request) {
    let uploadedFilePath: string | null = null;

    try {
        // Validate request origin
        if (!isValidOrigin(request)) {
            return NextResponse.json(
                { message: 'Invalid request origin' },
                { status: 403 }
            );
        }

        // Authentication
        const user = await getCurrentUser();

        if (!user) {
            return NextResponse.json(
                { message: 'Unauthorized' },
                { status: 401 }
            );
        }

        // Permission check
        if (!['admin', 'manager'].includes(user.role)) {
            return NextResponse.json(
                { message: 'Permission denied' },
                { status: 403 }
            );
        }

        // Read form data
        const formData = await request.formData();

        const type = formData.get('type');
        const id = formData.get('id');
        const file = formData.get('file');

        if (
            (type !== 'category' && type !== 'subcategory') ||
            typeof id !== 'string' ||
            !id.trim() ||
            !(file instanceof File)
        ) {
            return NextResponse.json(
                { message: 'Invalid upload details' },
                { status: 400 }
            );
        }

        // Validate image MIME type
        if (!ALLOWED_TYPES.includes(file.type)) {
            return NextResponse.json(
                {
                    message: 'Only JPG, PNG and WEBP images are allowed',
                },
                { status: 400 }
            );
        }

        // Validate image size
        if (file.size <= 0 || file.size > MAX_FILE_SIZE) {
            return NextResponse.json(
                {
                    message: 'Image must be smaller than 5MB',
                },
                { status: 400 }
            );
        }

        // Read and validate actual file signature
        const fileBuffer = Buffer.from(
            await file.arrayBuffer()
        );

        if (!isValidImageSignature(file.type, fileBuffer)) {
            return NextResponse.json(
                {
                    message:
                        'Invalid image file. The actual file format does not match the selected image type.',
                },
                { status: 400 }
            );
        }

        const table =
            type === 'category' ? 'categories' : 'subcategories';

        // Get existing image path
        const { data: existing, error: existingError } =
            await supabaseAdmin
                .from(table)
                .select('id, image_path')
                .eq('id', id)
                .maybeSingle();

        if (existingError) {
            console.error('Existing image lookup error:', existingError);

            return NextResponse.json(
                { message: 'Unable to find the selected record' },
                { status: 500 }
            );
        }

        if (!existing) {
            return NextResponse.json(
                { message: 'Selected record was not found' },
                { status: 404 }
            );
        }

        // Generate unique image path
        const extension = EXTENSION_MAP[file.type];

        const folder =
            type === 'category' ? 'categories' : 'subcategories';

        const filePath =
            `${folder}/${id}/${randomUUID()}.${extension}`;

        // Upload new image
        const { error: uploadError } = await supabaseAdmin.storage
            .from(BUCKET_NAME)
            .upload(filePath, fileBuffer, {
                contentType: file.type,
                cacheControl: '3600',
                upsert: false,
            });

        if (uploadError) {
            console.error('Image upload error:', uploadError);

            return NextResponse.json(
                { message: 'Failed to upload image' },
                { status: 500 }
            );
        }

        uploadedFilePath = filePath;

        // Update database with new image path
        const { error: updateError } = await supabaseAdmin
            .from(table)
            .update({
                image_path: filePath,
                updated_at: new Date().toISOString(),
            })
            .eq('id', id);

        if (updateError) {
            console.error('Image database update error:', updateError);

            // Remove newly uploaded image if database update fails
            const cleaned = await removeStorageFile(filePath);

            uploadedFilePath = cleaned ? null : filePath;

            return NextResponse.json(
                {
                    message: cleaned
                        ? 'Image could not be saved to the record. Upload cancelled.'
                        : 'Database update failed and temporary image cleanup also failed. Please check server logs.',
                },
                { status: 500 }
            );
        }

        // Database update succeeded. New image is now active.
        uploadedFilePath = null;

        // Delete previous image only after successful database update
        let oldImageDeleted = true;

        if (
            existing.image_path &&
            existing.image_path !== filePath
        ) {
            oldImageDeleted = await removeStorageFile(
                existing.image_path
            );
        }

        // Generate public image URL
        const { data: publicUrlData } = supabaseAdmin.storage
            .from(BUCKET_NAME)
            .getPublicUrl(filePath);

        if (!oldImageDeleted) {
            return NextResponse.json({
                message:
                    'New image uploaded successfully, but the previous image could not be deleted. Please check server logs.',
                image_path: filePath,
                image_url: publicUrlData.publicUrl,
                cleanup_pending: true,
            });
        }

        return NextResponse.json({
            message: 'Image uploaded successfully. Previous image removed.',
            image_path: filePath,
            image_url: publicUrlData.publicUrl,
            cleanup_pending: false,
        });

    } catch (error) {
        console.error('Category image upload error:', error);

        // Clean up an uploaded file if an unexpected error occurs
        if (uploadedFilePath) {
            await removeStorageFile(uploadedFilePath);
        }

        return NextResponse.json(
            { message: 'Internal server error' },
            { status: 500 }
        );
    }
}
