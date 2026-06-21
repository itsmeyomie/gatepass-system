import { Injectable } from '@angular/core';
import Tesseract from 'tesseract.js';

export interface OdometerOcrResult {
  odometerKm: number | null;
  rawText: string;
  confidence: number;
}

/**
 * Reads odometer values from dashboard photos using in-browser OCR.
 */
@Injectable({ providedIn: 'root' })
export class OdometerOcrService {
  async recognize(
    image: string | File | HTMLImageElement | HTMLCanvasElement,
    onProgress?: (pct: number) => void,
  ): Promise<OdometerOcrResult> {
    const { data } = await Tesseract.recognize(image, 'eng', {
      logger: (m) => {
        if (m.status === 'recognizing text' && onProgress) {
          onProgress(Math.round(m.progress * 100));
        }
      },
    });

    const rawText = (data.text ?? '').trim();
    return {
      odometerKm: this.extractOdometer(rawText),
      rawText,
      confidence: Math.round(data.confidence ?? 0),
    };
  }

  /** Pull the most likely odometer reading (km) from noisy OCR text. */
  extractOdometer(text: string): number | null {
    const normalized = text.replace(/[^\d.,\s]/g, ' ');
    const tokens = normalized.match(/\d[\d,.\s]{1,}\d|\d{3,7}/g) ?? [];

    const values = tokens
      .map((token) => {
        const digits = token.replace(/[^\d.]/g, '');
        const value = parseFloat(digits);
        return Number.isFinite(value) ? value : null;
      })
      .filter((v): v is number => v != null && v >= 0 && v <= 9999999);

    if (!values.length) return null;

    // Prefer the largest plausible odometer reading (usually 4–7 digits).
    const plausible = values.filter((v) => v >= 100);
    const pool = plausible.length ? plausible : values;
    return Math.round(Math.max(...pool) * 10) / 10;
  }
}
