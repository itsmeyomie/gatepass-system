import { Injectable } from '@angular/core';
import Tesseract from 'tesseract.js';

export interface PlateRecognitionResult {
  /** Best-guess normalized plate, e.g. "KDP 192V". */
  plate: string;
  /** Raw OCR text. */
  rawText: string;
  /** OCR confidence 0-100. */
  confidence: number;
}

/**
 * AI Vehicle Number Plate Recognition (BRD §5.4) using Tesseract OCR
 * (tesseract.js — in-browser, no server round-trip).
 */
@Injectable({ providedIn: 'root' })
export class PlateRecognitionService {
  /**
   * Run OCR on an image (data-URL, blob URL, File or HTMLImageElement) and
   * extract the most plate-like token.
   */
  async recognize(
    image: string | File | HTMLImageElement | HTMLCanvasElement,
    onProgress?: (pct: number) => void,
  ): Promise<PlateRecognitionResult> {
    const { data } = await Tesseract.recognize(image, 'eng', {
      logger: (m) => {
        if (m.status === 'recognizing text' && onProgress) {
          onProgress(Math.round(m.progress * 100));
        }
      },
    });

    const rawText = (data.text ?? '').trim();
    const plate = this.extractPlate(rawText);
    return { plate, rawText, confidence: Math.round(data.confidence ?? 0) };
  }

  /**
   * Heuristic to pull a license-plate-like string out of noisy OCR output.
   * Kenyan plates look like "KDP 192V" (3 letters, 3 digits, 1 letter) but we
   * also accept generic alphanumeric groups 5-8 chars long.
   */
  extractPlate(text: string): string {
    const cleaned = text
      .toUpperCase()
      .replace(/[^A-Z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    // Preferred pattern: KDP 192V / KDP192V
    const kePattern = /\b([A-Z]{3})\s?(\d{3})\s?([A-Z])\b/;
    const keMatch = cleaned.match(kePattern);
    if (keMatch) {
      return `${keMatch[1]} ${keMatch[2]}${keMatch[3]}`;
    }

    // Fallback: collapse spaces and find the longest alphanumeric token that
    // contains both letters and digits.
    const tokens = cleaned.split(' ').filter((t) => t.length >= 5 && t.length <= 8);
    const candidate = tokens
      .filter((t) => /[A-Z]/.test(t) && /\d/.test(t))
      .sort((a, b) => b.length - a.length)[0];

    return candidate ?? cleaned.replace(/\s+/g, '').slice(0, 8);
  }
}
