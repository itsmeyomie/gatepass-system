import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { VisitorService } from '../../../core/services/visitor.service';
import { DataStoreService } from '../../../core/services/data-store.service';
import { DepartmentService } from '../../../core/services/department.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { IdType } from '../../../core/models';

@Component({
  selector: 'app-visitor-register',
  imports: [FormsModule],
  templateUrl: './visitor-register.html',
  styleUrl: './visitor-register.scss',
})
export class VisitorRegister {
  private readonly visitorService = inject(VisitorService);
  private readonly store = inject(DataStoreService);
  private readonly deptApi = inject(DepartmentService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');
  private stream: MediaStream | null = null;

  readonly idTypes = Object.values(IdType);
  readonly employees = this.store.employees;
  readonly departments = this.deptApi.activeDepartmentNames;

  readonly photoUrl = signal<string | null>(null);
  readonly cameraActive = signal(false);
  readonly submitting = signal(false);

  // Form model
  model = {
    fullName: '',
    idType: IdType.NationalId,
    idNumber: '',
    company: '',
    phone: '',
    email: '',
    purpose: '',
    department: '',
    personVisited: '',
    vehiclePlate: '',
    vehicleMake: '',
    vehicleModel: '',
    vehicleColor: '',
    driverName: '',
  };

  onFileSelected(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => this.photoUrl.set(reader.result as string);
    reader.readAsDataURL(file);
  }

  async startCamera(): Promise<void> {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ video: true });
      this.cameraActive.set(true);
      const el = this.video()?.nativeElement;
      if (el) {
        el.srcObject = this.stream;
        await el.play();
      }
    } catch {
      this.cameraActive.set(false);
      alert('Unable to access camera. You can upload a photo instead.');
    }
  }

  capturePhoto(): void {
    const video = this.video()?.nativeElement;
    const canvas = this.canvas()?.nativeElement;
    if (!video || !canvas) return;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d')?.drawImage(video, 0, 0);
    this.photoUrl.set(canvas.toDataURL('image/png'));
    this.stopCamera();
  }

  stopCamera(): void {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.cameraActive.set(false);
  }

  clearPhoto(): void {
    this.photoUrl.set(null);
  }

  async submit(): Promise<void> {
    if (!this.model.fullName || !this.model.idNumber || !this.model.purpose || !this.model.department || !this.model.personVisited) {
      return;
    }
    this.submitting.set(true);
    try {
      const visitor = await this.visitorService.register({
        fullName: this.model.fullName,
        idType: this.model.idType,
        idNumber: this.model.idNumber,
        company: this.model.company || undefined,
        phone: this.model.phone || undefined,
        email: this.model.email || undefined,
        purpose: this.model.purpose,
        department: this.model.department,
        personVisited: this.model.personVisited,
        vehiclePlate: this.model.vehiclePlate || undefined,
        vehicleMake: this.model.vehicleMake || undefined,
        vehicleModel: this.model.vehicleModel || undefined,
        vehicleColor: this.model.vehicleColor || undefined,
        driverName: this.model.driverName || undefined,
        photoUrl: this.photoUrl() ?? undefined,
        registeredBy: this.auth.currentUser()?.fullName ?? 'Unknown',
      });
      this.toast.success(`Visitor ${visitor.fullName} registered — approval routed.`);
      this.router.navigate(['/visitors', visitor.id]);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not register visitor.';
      this.toast.error(message);
    } finally {
      this.submitting.set(false);
    }
  }
}
