import { Component, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { CloudinaryService } from '../../../core/services/cloudinary.service';
import { CompanyCarService } from '../../../core/services/company-car.service';
import { GatePassService } from '../../../core/services/gate-pass.service';
import { OdometerOcrService } from '../../../core/services/odometer-ocr.service';
import { PlateRecognitionService } from '../../../core/services/plate-recognition.service';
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
  private readonly plateOcr = inject(PlateRecognitionService);
  private readonly cloudinary = inject(CloudinaryService);
  private readonly toast = inject(ToastService);

  readonly mileageEvent = MileageEvent;
  readonly eventType = signal<MileageEvent>(MileageEvent.Entry);
  readonly selectedCarId = signal('');
  readonly driverName = signal('');
  readonly destination = signal('');
  readonly currentKm = signal<number | null>(null);
  readonly capturedPlate = signal('');
  readonly platePhotoUrl = signal<string | null>(null);
  readonly odometerPhotoUrl = signal<string | null>(null);
  readonly scanningPlate = signal(false);
  readonly plateScanProgress = signal(0);
  readonly plateOcrHint = signal('');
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
    return id ? this.passes.activePassForCar(id) : undefined;
  });

  readonly hasPassHistory = computed(() => {
    const id = this.selectedCarId();
    return id ? this.passes.hasAnyPassHistory(id) : false;
  });

  readonly entryEnabled = computed(() => !this.awaitingExitPass());

  readonly exitEnabled = computed(() => !!this.awaitingExitPass() || !this.hasPassHistory());

  readonly lastReading = computed(() => this.selectedCar()?.lastOdometerKm ?? 0);

  readonly pendingEntryKm = computed(() => {
    const pass = this.awaitingExitPass();
    return pass ? this.passes.lastEntryMileage(pass) : null;
  });

  readonly plateMismatch = computed(() => {
    const car = this.selectedCar();
    const plate = this.capturedPlate();
    return car && plate ? !this.fleet.platesMatch(car.plateNumber, plate) : false;
  });

  onCarChange(): void {
    const car = this.selectedCar();
    if (!car) return;
    this.currentKm.set(car.lastOdometerKm);
    this.capturedPlate.set(car.plateNumber);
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

  onPlateImageCaptured(dataUrl: string): void {
    this.platePhotoUrl.set(dataUrl);
    void this.runPlateOcr(dataUrl);
  }

  onOdometerImageCaptured(dataUrl: string): void {
    this.odometerPhotoUrl.set(dataUrl);
    void this.runOcr(dataUrl);
  }

  private async runPlateOcr(image: string): Promise<void> {
    this.scanningPlate.set(true);
    this.plateScanProgress.set(0);
    this.plateOcrHint.set('Reading number plate…');
    try {
      const result = await this.plateOcr.recognize(image, (pct) => this.plateScanProgress.set(pct));
      if (result.plate) {
        this.capturedPlate.set(result.plate);
        this.plateOcrHint.set(`Detected ${result.plate} (${result.confidence}% confidence)`);
        const matched = this.fleet.findByPlate(result.plate);
        if (matched) {
          this.selectedCarId.set(matched.id);
          this.onCarChange();
        }
      } else {
        this.plateOcrHint.set('Could not read plate — enter manually.');
      }
    } catch {
      this.plateOcrHint.set('Plate OCR failed. Enter the plate manually.');
    } finally {
      this.scanningPlate.set(false);
    }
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

  async submit(): Promise<void> {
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
    if (!this.capturedPlate().trim()) {
      this.toast.warning('Capture or enter the number plate.');
      return;
    }
    if (!this.fleet.platesMatch(car.plateNumber, this.capturedPlate())) {
      this.toast.warning(`Plate must match fleet vehicle (${car.plateNumber}).`);
      return;
    }
    if (!this.platePhotoUrl()) {
      this.toast.warning('Take a plate photo before submitting.');
      return;
    }

    const recordedBy = this.auth.currentUser()?.fullName ?? 'System';
    const authorizedBy = recordedBy;

    this.submitting.set(true);

    try {
      const plateUrl = await this.uploadPhoto(this.platePhotoUrl(), 'dessra-gatepass/plates');
      const odometerUrl = await this.uploadPhoto(this.odometerPhotoUrl(), 'dessra-gatepass/odometer');

      if (this.eventType() === MileageEvent.Exit) {
        const pass = this.awaitingExitPass();
        if (pass) {
          const entryKm = this.passes.lastEntryMileage(pass);
          if (entryKm != null && km < entryKm) {
            this.toast.warning(`Exit reading must be at least ${entryKm} km (entry reading).`);
            return;
          }
          const ok = await this.passes.recordExitMileage(pass.id, km, recordedBy, {
            capturedPlateNumber: this.capturedPlate().trim(),
            platePhotoUrl: plateUrl,
            odometerPhotoUrl: odometerUrl,
          });
          if (!ok) {
            this.toast.error('Could not record exit mileage.');
            return;
          }
          const trip = Math.round((km - (entryKm ?? km)) * 10) / 10;
          this.toast.success(`Exit recorded. Trip: ${trip} km · Cumulative updated.`);
        } else if (!this.hasPassHistory()) {
          const ok = await this.passes.recordInitialExitMileage({
            carId,
            odometerKm: km,
            recordedBy,
            capturedPlateNumber: this.capturedPlate().trim(),
            platePhotoUrl: plateUrl,
            odometerPhotoUrl: odometerUrl,
          });
          if (!ok) {
            this.toast.error('Could not record exit mileage.');
            return;
          }
          const trip = Math.round((km - car.lastOdometerKm) * 10) / 10;
          this.toast.success(`Exit recorded. Trip: ${trip} km · Cumulative updated.`);
        } else {
          this.toast.warning('No active entry found for this car. Record entry first.');
          return;
        }
      } else {
        if (this.awaitingExitPass()) {
          this.toast.warning('This car is already inside. Record exit mileage first.');
          return;
        }
        if (!this.driverName().trim()) {
          this.toast.warning('Enter the driver name for entry.');
          return;
        }
        await this.passes.issueCompanyCarEntry({
          carId,
          holderName: this.driverName().trim(),
          driverName: this.driverName().trim(),
          department: car.department,
          plateNumber: car.plateNumber,
          destination: this.destination().trim() || undefined,
          odometerKm: km,
          authorizedBy,
          recordedBy,
          capturedPlateNumber: this.capturedPlate().trim(),
          platePhotoUrl: plateUrl,
          odometerPhotoUrl: odometerUrl,
        });
        this.toast.success('Entry mileage recorded. Gate pass issued.');
      }

      this.resetForm(carId);
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : 'Could not save record.');
    } finally {
      this.submitting.set(false);
    }
  }

  private async uploadPhoto(dataUrl: string | null, folder: string): Promise<string | undefined> {
    if (!dataUrl) return undefined;
    if (this.cloudinary.enabled()) {
      const result = await this.cloudinary.uploadDataUrl(dataUrl, folder);
      return result.imageUrl;
    }
    return dataUrl;
  }

  private resetForm(keepCarId: string): void {
    const car = this.fleet.getById(keepCarId);
    this.platePhotoUrl.set(null);
    this.odometerPhotoUrl.set(null);
    this.plateOcrHint.set('');
    this.ocrHint.set('');
    this.destination.set('');
    this.driverName.set('');
    this.currentKm.set(car?.lastOdometerKm ?? null);
    this.capturedPlate.set(car?.plateNumber ?? '');
    if (this.passes.activePassForCar(keepCarId)) {
      this.eventType.set(MileageEvent.Exit);
    } else {
      this.eventType.set(MileageEvent.Entry);
    }
  }
}
