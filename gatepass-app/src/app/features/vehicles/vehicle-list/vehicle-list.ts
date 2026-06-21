import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { VehicleService } from '../../../core/services/vehicle.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { StatusBadge } from '../../../shared/status-badge/status-badge';
import { Vehicle, VehicleStatus, VehicleType } from '../../../core/models';

@Component({
  selector: 'app-vehicle-list',
  imports: [DatePipe, RouterLink, StatusBadge, FormsModule],
  templateUrl: './vehicle-list.html',
  styleUrl: './vehicle-list.scss',
})
export class VehicleList {
  private readonly vehicleService = inject(VehicleService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  readonly types = Object.values(VehicleType);
  readonly statuses = ['All', VehicleStatus.Inside, VehicleStatus.Exited];
  readonly filter = signal<string>('All');
  readonly search = signal<string>('');
  readonly editing = signal<Vehicle | null>(null);

  readonly canRegister = computed(() => this.auth.can('vehicles.register'));
  readonly canExit = computed(() => this.auth.can('vehicles.exit'));
  readonly canManage = computed(() => this.auth.can('vehicles.register'));

  readonly vehicles = computed(() => {
    const f = this.filter();
    const q = this.search().toLowerCase().trim();
    return this.vehicleService.currentVehicles().filter((v) => {
      const matchStatus = f === 'All' || v.status === f;
      const matchSearch =
        !q ||
        v.plateNumber.toLowerCase().includes(q) ||
        v.ownerOrCompany.toLowerCase().includes(q) ||
        v.driverName.toLowerCase().includes(q);
      return matchStatus && matchSearch;
    });
  });

  setFilter(status: string): void {
    this.filter.set(status);
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  recordExit(id: string): void {
    this.vehicleService.recordExit(id);
    this.toast.success('Vehicle exit recorded.');
  }

  startEdit(vehicle: Vehicle): void {
    this.editing.set({ ...vehicle });
  }

  saveEdit(): void {
    const v = this.editing();
    if (!v?.plateNumber || !v.driverName) {
      this.toast.warning('Plate and driver are required.');
      return;
    }
    this.vehicleService.update(v.id, v);
    this.editing.set(null);
    this.toast.success('Vehicle record updated.');
  }

  deleteVehicle(vehicle: Vehicle): void {
    if (!confirm(`Delete vehicle record ${vehicle.plateNumber}? This cannot be undone.`)) return;
    this.vehicleService.delete(vehicle.id);
    this.editing.set(null);
    this.toast.success('Vehicle record deleted.');
  }
}
