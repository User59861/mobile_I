// Image upload utility for App Storage
// Uploads captured images to Replit App Storage instead of storing base64 in database

/**
 * Uploads an image to App Storage and returns the normalized object path
 * @param imageDataUrl - Base64 data URL of the image
 * @returns Normalized object path for database storage (e.g., /objects/scan-images/uuid.jpg)
 */
export async function uploadScanImage(imageDataUrl: string): Promise<string> {
  try {
    // Step 1: Get presigned upload URL from backend
    const uploadResponse = await fetch('/api/scan-images/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });

    if (!uploadResponse.ok) {
      const errorText = await uploadResponse.text();
      console.error('Upload URL request failed:', errorText);
      throw new Error(`Failed to get upload URL: ${uploadResponse.status}`);
    }

    const { uploadURL, objectPath } = await uploadResponse.json();
    console.log('[ImageUpload] Got upload URL:', { uploadURL: uploadURL.substring(0, 100) + '...', objectPath });

    // Step 2: Convert base64 data URL to blob
    const response = await fetch(imageDataUrl);
    const blob = await response.blob();
    console.log('[ImageUpload] Converted to blob:', { size: blob.size, type: blob.type });

    // Step 3: Upload image to GCS using presigned URL (no Content-Type header to avoid conflicts)
    const putResponse = await fetch(uploadURL, {
      method: 'PUT',
      body: blob,
    });

    console.log('[ImageUpload] PUT response:', { status: putResponse.status, ok: putResponse.ok });

    if (!putResponse.ok) {
      const errorText = await putResponse.text();
      console.error('Upload PUT request failed:', errorText);
      throw new Error(`Failed to upload image to storage: ${putResponse.status}`);
    }

    // Step 4: Return the normalized object path for database storage
    console.log('[ImageUpload] Upload successful, returning path:', objectPath);
    return objectPath;
  } catch (error) {
    console.error('[ImageUpload] Upload error:', error);
    throw error;
  }
}
