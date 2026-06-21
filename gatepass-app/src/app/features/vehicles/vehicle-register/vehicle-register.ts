import { Component, OnInit, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { VehicleService } from '../../../core/services/vehicle.service';
import { AuthService } from '../../../core/services/auth.service';
import { VehicleType } from '../../../core/models';

@Component({
  selector: 'app-vehicle-register',
  imports: [FormsModule],
  templateUrl: './vehicle-register.html',
  styleUrl: './vehicle-register.scss',
})
export class VehicleRegister implements OnInit {
  // Query-param prefill from the plate recognition module.
  readonly plate = input<string>('');
  readonly company = input<string>('');
  readonly driver = input<string>('');
  readonly type = input<string>('');

  private readonly vehicleService = inject(VehicleService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly vehicleTypes = Object.values(VehicleType);
  readonly photoUrl = signal<string | null>(null);

  model = {
    plateNumber: '',
    type: VehicleType.Car,
    make: '',
    color: '',
    ownerOrCompany: '',
    driverName: '',
    driverPhone: '',
    driverIdNumber: '',
    purpose: '',
  };

  ngOnInit(): void {
    if (this.plate()) this.model.plateNumber = this.plate();
    if (this.company()) this.model.ownerOrCompany = this.company();
    if (this.driver()) this.model.driverName = this.driver();
    if (this.type() && this.vehicleTypes.includes(this.type() as VehicleType)) {
      this.model.type = this.type() as VehicleType;
    }
  }

  onFileSelected(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => this.photoUrl.set(reader.result as string);
    reader.readAsDataURL(file);
  }

  clearPhoto(): void {
    this.photoUrl.set(null);
  }

  submit(): void {
    if (!this.model.plateNumber || !this.model.ownerOrCompany || !this.model.driverName || !this.model.purpose) {
      return;
    }
    this.vehicleService.register({
      plateNumber: this.model.plateNumber.toUpperCase(),
      type: this.model.type,
      make: this.model.make || undefined,
      color: this.model.color || undefined,
      ownerOrCompany: this.model.ownerOrCompany,
      driverName: this.model.driverName,
      driverPhone: this.model.driverPhone || undefined,
      driverIdNumber: this.model.driverIdNumber || undefined,
      purpose: this.model.purpose,
      photoUrl: this.photoUrl() ?? undefined,
      registeredBy: this.auth.currentUser()?.fullName ?? 'Unknown',
    });
    this.router.navigateByUrl('/vehicles');
  }
}
