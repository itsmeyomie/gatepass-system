import { Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';

export interface CloudinaryUploadResult {
  imageUrl: string;
  storagePath: string;
  publicId: string;
}

/**
 * Upload images to Cloudinary (unsigned preset). Replaces Firebase Storage for photos.
 */
@Injectable({ providedIn: 'root' })
export class CloudinaryService {
  enabled(): boolean {
    const c = environment.cloudinary;
    return !!c?.cloudName && !!c?.uploadPreset;
  }

  async uploadDataUrl(dataUrl: string, folder?: string): Promise<CloudinaryUploadResult> {
    const blob = await (await fetch(dataUrl)).blob();
    return this.uploadBlob(blob, folder);
  }

  async uploadBlob(blob: Blob, folder?: string): Promise<CloudinaryUploadResult> {
    if (!this.enabled()) {
      throw new Error('Cloudinary is not configured. Set cloudName and uploadPreset in environment.');
    }

    const { cloudName, uploadPreset, folder: defaultFolder } = environment.cloudinary!;
    const targetFolder = folder ?? defaultFolder ?? 'dessra-gatepass';

    const body = new FormData();
    body.append('file', blob);
    body.append('upload_preset', uploadPreset);
    body.append('folder', targetFolder);

    const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, {
      method: 'POST',
      body,
    });

    if (!response.ok) {
      const text = await response.text();
      throw new Error(`Cloudinary upload failed (${response.status}): ${text}`);
    }

    const json = (await response.json()) as {
      secure_url: string;
      public_id: string;
    };

    return {
      imageUrl: json.secure_url,
      storagePath: `cloudinary:${json.public_id}`,
      publicId: json.public_id,
    };
  }
}
