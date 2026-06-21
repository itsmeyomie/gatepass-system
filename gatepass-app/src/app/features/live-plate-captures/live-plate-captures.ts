import { Component, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router } from '@angular/router';
import { PlateCapture } from '../../core/models/plate-capture.model';
import { AuthService } from '../../core/services/auth.service';
import { PlateCaptureService } from '../../core/services/plate-capture.service';
import { PlateRecognitionService } from '../../core/services/plate-recognition.service';
import { VehicleService } from '../../core/services/vehicle.service';
import { VehicleHistory } from '../../core/models';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-live-plate-captures',
  imports: [DatePipe],
  templateUrl: './live-plate-captures.html',
  styleUrl: './live-plate-captures.scss',
})
export class LivePlateCaptures {
  private readonly captureService = inject(PlateCaptureService);
  private readonly ocr = inject(PlateRecognitionService);
  private readonly vehicleService = inject(VehicleService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly captures = this.captureService.captures;
  readonly loading = this.captureService.loading;
  readonly isDemoMode = this.auth.isDemoMode;
  readonly isTestMode = environment.testMode;

  readonly selected = signal<PlateCapture | null>(null);
  readonly processing = signal(false);
  readonly ocrProgress = signal(0);
  readonly detectedPlate = signal('');
  readonly history = signal<VehicleHistory | null>(null);

  selectCapture(capture: PlateCapture): void {
    this.selected.set(capture);
    this.detectedPlate.set(capture.plateNumber ?? '');
    this.history.set(
      capture.plateNumber ? this.vehicleService.lookupHistory(capture.plateNumber) : null,
    );
  }

  closeDetail(): void {
    this.selected.set(null);
    this.detectedPlate.set('');
    this.history.set(null);
  }

  async runOcr(): Promise<void> {
    const capture = this.selected();
    if (!capture?.imageUrl) return;

    this.processing.set(true);
    this.ocrProgress.set(0);
    try {
      const result = await this.ocr.recognize(capture.imageUrl, (pct) => this.ocrProgress.set(pct));
      this.detectedPlate.set(result.plate);
      this.history.set(this.vehicleService.lookupHistory(result.plate));
      await this.captureService.updateStatus(capture.id, 'processed', result.plate);
    } finally {
      this.processing.set(false);
    }
  }

  applyPlate(event: Event): void {
    const value = (event.target as HTMLInputElement).value.toUpperCase();
    this.detectedPlate.set(value);
    this.history.set(this.vehicleService.lookupHistory(value));
  }

  async markMatched(): Promise<void> {
    const capture = this.selected();
    if (!capture) return;
    const plate = this.detectedPlate().trim();
    await this.captureService.updateStatus(capture.id, 'matched', plate || undefined);
    this.closeDetail();
  }

  registerVehicle(): void {
    const h = this.history();
    this.router.navigate(['/vehicles/register'], {
      queryParams: {
        plate: this.detectedPlate(),
        company: h?.company ?? '',
        driver: h?.knownDriver ?? '',
        type: h?.knownType ?? '',
      },
    });
  }

  /** Demo-only: inject a sample capture for testing without Android/Firebase. */
  simulateCapture(): void {
    this.captureService.addDemoCapture({
      imageUrl:
        'data:image/svg+xml,' +
        encodeURIComponent(
          '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><rect fill="#1a1a2e" width="400" height="200"/><rect x="80" y="60" width="240" height="80" rx="8" fill="#fff" stroke="#333" stroke-width="4"/><text x="200" y="115" text-anchor="middle" font-family="monospace" font-size="36" font-weight="bold" fill="#000">KDP 192V</text></svg>',
        ),
      storagePath: 'demo/simulated-plate.svg',
      plateNumber: 'KDP 192V',
      capturedBy: this.auth.currentUser()?.uid ?? 'u_security',
      capturedByName: this.auth.currentUser()?.fullName ?? 'James Mwangi',
      capturedAt: new Date(),
      status: 'pending',
      deviceInfo: 'Web demo simulator',
    });
  }

  statusLabel(status: string): string {
    switch (status) {
      case 'matched':
        return 'Matched';
      case 'processed':
        return 'Processed';
      default:
        return 'Pending';
    }
  }
}
