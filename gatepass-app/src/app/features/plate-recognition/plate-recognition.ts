import { Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router } from '@angular/router';
import { PlateRecognitionService } from '../../core/services/plate-recognition.service';
import { VehicleService } from '../../core/services/vehicle.service';
import { VehicleHistory } from '../../core/models';
import { ImageCapturePanel } from '../../shared/image-capture-panel/image-capture-panel';

@Component({
  selector: 'app-plate-recognition',
  imports: [DatePipe, ImageCapturePanel],  templateUrl: './plate-recognition.html',
  styleUrl: './plate-recognition.scss',
})
export class PlateRecognition {
  private readonly ocr = inject(PlateRecognitionService);
  private readonly vehicleService = inject(VehicleService);
  private readonly router = inject(Router);

  readonly imageUrl = signal<string | null>(null);
  readonly scanning = signal(false);
  readonly progress = signal(0);
  readonly plate = signal<string>('');
  readonly rawText = signal<string>('');
  readonly confidence = signal<number>(0);
  readonly history = signal<VehicleHistory | null>(null);
  readonly scanned = signal(false);

  onImageCaptured(image: string): void {
    this.reset();
    this.imageUrl.set(image);
    this.runScan(image);
  }

  private async runScan(image: string): Promise<void> {    this.scanning.set(true);
    this.progress.set(0);
    try {
      const result = await this.ocr.recognize(image, (pct) => this.progress.set(pct));
      this.plate.set(result.plate);
      this.rawText.set(result.rawText);
      this.confidence.set(result.confidence);
      this.history.set(this.vehicleService.lookupHistory(result.plate));
      this.scanned.set(true);
    } catch {
      this.rawText.set('OCR failed. Please try another image.');
    } finally {
      this.scanning.set(false);
    }
  }

  /** Manual override + re-lookup if OCR mis-reads the plate. */
  applyPlate(event: Event): void {
    const value = (event.target as HTMLInputElement).value.toUpperCase();
    this.plate.set(value);
    this.history.set(this.vehicleService.lookupHistory(value));
  }

  registerVehicle(): void {
    const h = this.history();
    this.router.navigate(['/vehicles/register'], {
      queryParams: {
        plate: this.plate(),
        company: h?.company ?? '',
        driver: h?.knownDriver ?? '',
        type: h?.knownType ?? '',
      },
    });
  }

  private reset(): void {
    this.scanned.set(false);
    this.plate.set('');
    this.rawText.set('');
    this.confidence.set(0);
    this.history.set(null);
  }
}
