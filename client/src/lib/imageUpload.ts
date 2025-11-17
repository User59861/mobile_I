// Image upload utility for App Storage
// Uploads captured images to Replit App Storage instead of storing base64 in database

/**
 * Uploads an image to App Storage and returns the object path
 * @param imageDataUrl - Base64 data URL of the image
 * @returns Object path for database storage (e.g., /objects/scan-images/uuid.jpg)
 */
export async function uploadScanImage(imageDataUrl: string): Promise<string> {
  try {
    // Step 1: Get presigned upload URL from backend
    const uploadResponse = await fetch('/api/scan-images/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    });

    if (!uploadResponse.ok) {
      throw new Error('Failed to get upload URL');
    }

    const { uploadURL, objectPath } = await uploadResponse.json();

    // Step 2: Convert base64 data URL to blob
    const response = await fetch(imageDataUrl);
    const blob = await response.blob();

    // Step 3: Upload image to GCS using presigned URL
    const putResponse = await fetch(uploadURL, {
      method: 'PUT',
      headers: {
        'Content-Type': 'image/jpeg',
      },
      body: blob,
    });

    if (!putResponse.ok) {
      throw new Error('Failed to upload image to storage');
    }

    // Step 4: Return the object path for database storage
    return objectPath;
  } catch (error) {
    console.error('Image upload error:', error);
    throw error;
  }
}
