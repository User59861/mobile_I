// Object Storage Service for scan images
// Reference: blueprint:javascript_object_storage
import { Storage, File } from "@google-cloud/storage";
import { Response } from "express";
import { randomUUID } from "crypto";

const REPLIT_SIDECAR_ENDPOINT = "http://127.0.0.1:1106";

// Object storage client configured for Replit App Storage
export const objectStorageClient = new Storage({
  credentials: {
    audience: "replit",
    subject_token_type: "access_token",
    token_url: `${REPLIT_SIDECAR_ENDPOINT}/token`,
    type: "external_account",
    credential_source: {
      url: `${REPLIT_SIDECAR_ENDPOINT}/credential`,
      format: {
        type: "json",
        subject_token_field_name: "access_token",
      },
    },
    universe_domain: "googleapis.com",
  },
  projectId: "",
});

export class ObjectNotFoundError extends Error {
  constructor() {
    super("Object not found");
    this.name = "ObjectNotFoundError";
    Object.setPrototypeOf(this, ObjectNotFoundError.prototype);
  }
}

export class ObjectStorageService {
  constructor() {}

  // Get the private object directory from env
  getPrivateObjectDir(): string {
    const dir = process.env.PRIVATE_OBJECT_DIR || "";
    if (!dir) {
      throw new Error(
        "PRIVATE_OBJECT_DIR not set. Create a bucket in 'Object Storage' " +
          "tool and set PRIVATE_OBJECT_DIR env var."
      );
    }
    return dir;
  }

  // Get upload URL for a new scan image
  async getScanImageUploadURL(contentType: string = 'image/jpeg', extension: string = 'jpg'): Promise<{ uploadURL: string; objectPath: string }> {
    const privateObjectDir = this.getPrivateObjectDir();
    const objectId = randomUUID();
    const fullPath = `${privateObjectDir}/scan-images/${objectId}.${extension}`;

    console.log('[ObjectStorage] Upload - privateObjectDir:', privateObjectDir);
    console.log('[ObjectStorage] Upload - fullPath:', fullPath);
    console.log('[ObjectStorage] Upload - contentType:', contentType);

    const { bucketName, objectName } = parseObjectPath(fullPath);
    console.log('[ObjectStorage] Upload - bucketName:', bucketName);
    console.log('[ObjectStorage] Upload - objectName:', objectName);

    const uploadURL = await signObjectURL({
      bucketName,
      objectName,
      method: "PUT",
      ttlSec: 900, // 15 minutes
      contentType, // Use provided content type for GCS signature
    });

    // Return normalized path for database storage
    const normalizedPath = `/objects/scan-images/${objectId}.${extension}`;
    console.log('[ObjectStorage] Upload - normalized path returned:', normalizedPath);
    
    return { uploadURL, objectPath: normalizedPath };
  }

  // Get the object file from the normalized path
  async getObjectEntityFile(objectPath: string): Promise<File> {
    console.log('[ObjectStorage] Retrieve - requested objectPath:', objectPath);
    
    if (!objectPath.startsWith("/objects/")) {
      console.log('[ObjectStorage] Retrieve - ERROR: path does not start with /objects/');
      throw new ObjectNotFoundError();
    }

    const parts = objectPath.slice(1).split("/");
    console.log('[ObjectStorage] Retrieve - parts after slice(1).split("/"):', parts);
    
    if (parts.length < 2) {
      console.log('[ObjectStorage] Retrieve - ERROR: parts length < 2');
      throw new ObjectNotFoundError();
    }

    const entityId = parts.slice(1).join("/");
    console.log('[ObjectStorage] Retrieve - entityId:', entityId);
    
    let entityDir = this.getPrivateObjectDir();
    console.log('[ObjectStorage] Retrieve - entityDir (PRIVATE_OBJECT_DIR):', entityDir);
    
    if (!entityDir.endsWith("/")) {
      entityDir = `${entityDir}/`;
    }
    console.log('[ObjectStorage] Retrieve - entityDir with slash:', entityDir);
    
    const objectEntityPath = `${entityDir}${entityId}`;
    console.log('[ObjectStorage] Retrieve - objectEntityPath:', objectEntityPath);
    
    const { bucketName, objectName } = parseObjectPath(objectEntityPath);
    console.log('[ObjectStorage] Retrieve - bucketName:', bucketName);
    console.log('[ObjectStorage] Retrieve - objectName:', objectName);
    
    const bucket = objectStorageClient.bucket(bucketName);
    const objectFile = bucket.file(objectName);
    const [exists] = await objectFile.exists();
    console.log('[ObjectStorage] Retrieve - file exists:', exists);
    
    if (!exists) {
      console.log('[ObjectStorage] Retrieve - ERROR: file does not exist in storage');
      throw new ObjectNotFoundError();
    }
    return objectFile;
  }

  // Download object file to HTTP response
  async downloadObject(file: File, res: Response, cacheTtlSec: number = 3600) {
    try {
      const [metadata] = await file.getMetadata();
      
      res.set({
        "Content-Type": metadata.contentType || "image/jpeg",
        "Content-Length": metadata.size,
        "Cache-Control": `public, max-age=${cacheTtlSec}`,
      });

      const stream = file.createReadStream();

      stream.on("error", (err) => {
        console.error("Stream error:", err);
        if (!res.headersSent) {
          res.status(500).json({ error: "Error streaming file" });
        }
      });

      stream.pipe(res);
    } catch (error) {
      console.error("Error downloading file:", error);
      if (!res.headersSent) {
        res.status(500).json({ error: "Error downloading file" });
      }
    }
  }
}

function parseObjectPath(path: string): {
  bucketName: string;
  objectName: string;
} {
  if (!path.startsWith("/")) {
    path = `/${path}`;
  }
  const pathParts = path.split("/");
  if (pathParts.length < 3) {
    throw new Error("Invalid path: must contain at least a bucket name");
  }

  const bucketName = pathParts[1];
  const objectName = pathParts.slice(2).join("/");

  return {
    bucketName,
    objectName,
  };
}

async function signObjectURL({
  bucketName,
  objectName,
  method,
  ttlSec,
  contentType,
}: {
  bucketName: string;
  objectName: string;
  method: "GET" | "PUT" | "DELETE" | "HEAD";
  ttlSec: number;
  contentType?: string;
}): Promise<string> {
  const request: any = {
    bucket_name: bucketName,
    object_name: objectName,
    method,
    expires_at: new Date(Date.now() + ttlSec * 1000).toISOString(),
  };
  
  // Add content_type if provided (required for PUT operations)
  if (contentType) {
    request.content_type = contentType;
  }
  
  const response = await fetch(
    `${REPLIT_SIDECAR_ENDPOINT}/object-storage/signed-object-url`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(request),
    }
  );
  if (!response.ok) {
    throw new Error(
      `Failed to sign object URL, errorcode: ${response.status}, ` +
        `make sure you're running on Replit`
    );
  }

  const { signed_url: signedURL } = await response.json();
  return signedURL;
}
