import { Component, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { CompanyCarService } from '../../../core/services/company-car.service';
import { GatePassService } from '../../../core/services/gate-pass.service';
import { OdometerOcrService } from '../../../core/services/odometer-ocr.service';
import { ToastService } from '../../../core/services/toast.service';
import { MileageEvent } from '../../../core/models';
import { ImageCapturePanel } from '../../../shared/image-capture-panel/image-capture-panel';

@Component({
  selector: 'app-company-car-mileage',
  imports: [FormsModule, DecimalPipe, RouterLink, ImageCapturePanel],
  templateUrl: './company-car-mileage.html',
  styleUrl: './company-car-mileage.scss',
})
export class CompanyCarMileage {
  private readonly auth = inject(AuthService);
  private readonly fleet = inject(CompanyCarService);
  private readonly passes = inject(GatePassService);
  private readonly ocr = inject(OdometerOcrService);
  private readonly toast = inject(ToastService);

  readonly mileageEvent = MileageEvent;
  readonly eventType = signal<MileageEvent>(MileageEvent.Entry);
  readonly selectedCarId = signal('');
  readonly driverName = signal('');
  readonly destination = signal('');
  readonly currentKm = signal<number | null>(null);
  readonly photoUrl = signal<string | null>(null);
  readonly scanning = signal(false);
  readonly scanProgress = signal(0);
  readonly ocrHint = signal('');
  readonly submitting = signal(false);

  readonly companyCars = this.fleet.activeFleet;

  readonly selectedCar = computed(() => {
    const id = this.selectedCarId();
    return id ? this.fleet.getById(id) : undefined;
  });

  readonly cumulativeKm = computed(() => {
    const id = this.selectedCarId();
    return id ? this.fleet.cumulativeTripKm(id) : 0;
  });

  readonly awaitingExitPass = computed(() => {
    const id = this.selectedCarId();
    return id ? this.passes.findAwaitingExitPass(id) : undefined;
  });

  readonly lastReading = computed(() => this.selectedCar()?.lastOdometerKm ?? 0);

  readonly pendingEntryKm = computed(() => {
    const pass = this.awaitingExitPass();
    return pass ? this.passes.lastEntryMileage(pass) : null;
  });

  onCarChange(): void {
    const car = this.selectedCar();
    if (!car) return;
    this.currentKm.set(car.lastOdometerKm);
    if (this.awaitingExitPass()) {
      this.eventType.set(MileageEvent.Exit);
    } else {
      this.eventType.set(MileageEvent.Entry);
    }
  }

  setEvent(event: MileageEvent): void {
    this.eventType.set(event);
    if (event === MileageEvent.Entry) {
      this.currentKm.set(this.lastReading());
    } else {
      const entry = this.pendingEntryKm();
      if (entry != null) this.currentKm.set(entry);
    }
  }

  onImageCaptured(dataUrl: string): void {
    this.photoUrl.set(dataUrl);
    this.runOcr(dataUrl);
  }

  private async runOcr(image: string): Promise<void> {
    this.scanning.set(true);
    this.scanProgress.set(0);
    this.ocrHint.set('Reading odometer from photo…');
    try {
      const result = await this.ocr.recognize(image, (pct) => this.scanProgress.set(pct));
      if (result.odometerKm != null) {
        this.currentKm.set(result.odometerKm);
        this.ocrHint.set(`Detected ${result.odometerKm.toLocaleString()} km (${result.confidence}% confidence)`);
      } else {
        this.ocrHint.set('Could not detect a reading — enter the value manually.');
      }
    } catch {
      this.ocrHint.set('OCR failed. Enter the odometer reading manually.');
    } finally {
      this.scanning.set(false);
    }
  }

  submit(): void {
    const carId = this.selectedCarId();
    const car = this.selectedCar();
    const km = this.currentKm();
    if (!carId || !car) {
      this.toast.warning('Select a company car.');
      return;
    }
    if (km == null || km < 0) {
      this.toast.warning('Enter the current odometer reading (km).');
      return;
    }
    if (km < car.lastOdometerKm) {
      this.toast.warning(`Reading cannot be less than last recorded (${car.lastOdometerKm} km).`);
      return;
    }

    const recordedBy = this.auth.currentUser()?.fullName ?? 'System';
    const authorizedBy = recordedBy;
    const photo = this.photoUrl() ?? undefined;

    this.submitting.set(true);

    if (this.eventType() === MileageEvent.Exit) {
      const pass = this.awaitingExitPass();
      if (!pass) {
        this.toast.warning('No active entry found for this car. Record entry first.');
        this.submitting.set(false);
        return;
      }
      const entryKm = this.passes.lastEntryMileage(pass);
      if (entryKm != null && km < entryKm) {
        this.toast.warning(`Exit reading must be at least ${entryKm} km (entry reading).`);
        this.submitting.set(false);
        return;
      }
      if (!this.passes.recordExitMileage(pass.id, km, recordedBy, photo)) {
        this.toast.error('Could not record exit mileage.');
        this.submitting.set(false);
        return;
      }
      const trip = Math.round((km - (entryKm ?? km)) * 10) / 10;
      this.toast.success(`Exit recorded. Trip: ${trip} km · Cumulative updated.`);
    } else {
      if (this.awaitingExitPass()) {
        this.toast.warning('This car is already inside. Record exit mileage first.');
        this.submitting.set(false);
        return;
      }
      if (!this.driverName().trim()) {
        this.toast.warning('Enter the driver name for entry.');
        this.submitting.set(false);
        return;
      }
      this.passes.issueCompanyCarEntry({
        carId,
        holderName: this.driverName().trim(),
        driverName: this.driverName().trim(),
        department: car.department,
        plateNumber: car.plateNumber,
        destination: this.destination().trim() || undefined,
        odometerKm: km,
        authorizedBy,
        recordedBy,
        photoDataUrl: photo,
      });
      this.toast.success('Entry mileage recorded. Gate pass issued.');
    }

    this.resetForm(carId);
    this.submitting.set(false);
  }

  private resetForm(keepCarId: string): void {
    const car = this.fleet.getById(keepCarId);
    this.photoUrl.set(null);
    this.ocrHint.set('');
    this.destination.set('');
    this.driverName.set('');
    this.currentKm.set(car?.lastOdometerKm ?? null);
    if (this.passes.findAwaitingExitPass(keepCarId)) {
      this.eventType.set(MileageEvent.Exit);
    } else {
      this.eventType.set(MileageEvent.Entry);
    }
  }
}
