export type PlateCaptureStatus = 'pending' | 'processed' | 'matched';

/**
 * Plate capture uploaded from the Android field app (or web OCR module).
 * Stored in Firestore `plateCaptures/{id}`.
 */
export interface PlateCapture {
  id: string;
  imageUrl: string;
  storagePath: string;
  plateNumber: string | null;
  capturedBy: string;
  capturedByName: string;
  capturedAt: Date;
  status: PlateCaptureStatus;
  deviceInfo?: string;
  ocrConfidence?: number;
}
