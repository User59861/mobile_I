// Image upload utility for App Storage
// Uploads captured images to Replit App Storage instead of storing base64 in database

/**
 * Extract MIME type from data URL
 * @param dataUrl - Base64 data URL
 * @returns MIME type (e.g., "image/jpeg", "image/png")
 */
function getMimeTypeFromDataUrl(dataUrl: string): string {
  const match = dataUrl.match(/^data:([^;]+);/);
  if (!match) {
    throw new Error('Invalid data URL format');
  }
  return match[1];
}

/**
 * Uploads an image to App Storage and returns the normalized object path
 * @param imageDataUrl - Base64 data URL of the image
 * @returns Normalized object path for database storage (e.g., /objects/scan-images/uuid.jpg)
 */
export async function uploadScanImage(imageDataUrl: string): Promise<string> {
  try {
    // Step 1: Detect MIME type from data URL
    const contentType = getMimeTypeFromDataUrl(imageDataUrl);
    console.log('[ImageUpload] Detected content type:', { contentType });

    // Step 2: Get presigned upload URL from backend with content type
    // Backend derives file extension server-side for security
    const uploadResponse = await fetch('/api/scan-images/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contentType }),
    });

    if (!uploadResponse.ok) {
      const errorText = await uploadResponse.text();
      console.error('Upload URL request failed:', errorText);
      throw new Error(`Failed to get upload URL: ${uploadResponse.status}`);
    }

    const { uploadURL, objectPath } = await uploadResponse.json();
    console.log('[ImageUpload] Got upload URL:', { uploadURL: uploadURL.substring(0, 100) + '...', objectPath });

    // Step 3: Convert base64 data URL to blob
    const response = await fetch(imageDataUrl);
    const blob = await response.blob();
    console.log('[ImageUpload] Converted to blob:', { size: blob.size, type: blob.type });

    // Step 4: Upload image to GCS using presigned URL with matching Content-Type
    const putResponse = await fetch(uploadURL, {
      method: 'PUT',
      headers: {
        'Content-Type': contentType,
      },
      body: blob,
    });

    console.log('[ImageUpload] PUT response:', { status: putResponse.status, ok: putResponse.ok });

    if (!putResponse.ok) {
      const errorText = await putResponse.text();
      console.error('Upload PUT request failed:', errorText);
      throw new Error(`Failed to upload image to storage: ${putResponse.status}`);
    }

    // Step 5: Return the normalized object path for database storage
    console.log('[ImageUpload] Upload successful, returning path:', objectPath);
    return objectPath;
  } catch (error) {
    console.error('[ImageUpload] Upload error:', error);
    throw error;
  }
}
