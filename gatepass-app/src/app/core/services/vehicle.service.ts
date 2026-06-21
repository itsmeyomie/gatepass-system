import { Injectable, inject } from '@angular/core';
import { DataStoreService } from './data-store.service';
import { Vehicle, VehicleHistory, VehicleStatus } from '../models';

function monthsBetween(date: Date): { sameMonth: boolean; sameYear: boolean } {
  const now = new Date();
  const d = new Date(date);
  return {
    sameMonth: d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear(),
    sameYear: d.getFullYear() === now.getFullYear(),
  };
}

/**
 * Vehicle management & history lookup (BRD §5.3, §5.4).
 */
@Injectable({ providedIn: 'root' })
export class VehicleService {
  private readonly store = inject(DataStoreService);

  readonly vehicles = this.store.vehicles;

  /** Distinct, most-recent record per plate, for the management list view. */
  currentVehicles(): Vehicle[] {
    return [...this.store.vehicles()]
      .sort((a, b) => (b.entryTime?.getTime() ?? 0) - (a.entryTime?.getTime() ?? 0));
  }

  register(data: Omit<Vehicle, 'id' | 'status' | 'createdAt' | 'entryTime'>): Vehicle {
    const vehicle: Vehicle = {
      ...data,
      id: this.store.newId('veh'),
      status: VehicleStatus.Inside,
      entryTime: new Date(),
      createdAt: new Date(),
    };
    this.store.vehicles.update((list) => [vehicle, ...list]);
    return vehicle;
  }

  recordExit(vehicleId: string): void {
    this.store.vehicles.update((list) =>
      list.map((v) =>
        v.id === vehicleId ? { ...v, status: VehicleStatus.Exited, exitTime: new Date() } : v,
      ),
    );
  }

  update(vehicleId: string, patch: Partial<Vehicle>): void {
    this.store.vehicles.update((list) =>
      list.map((v) => (v.id === vehicleId ? { ...v, ...patch, id: v.id } : v)),
    );
  }

  delete(vehicleId: string): void {
    this.store.vehicles.update((list) => list.filter((v) => v.id !== vehicleId));
  }

  /**
   * Look up the visit history for a plate (BRD §5.4 — AI plate recognition).
   * Returns null when the plate has never been seen.
   */
  lookupHistory(plate: string): VehicleHistory | null {
    const normalized = plate.replace(/\s+/g, '').toUpperCase();
    const matches = this.store.vehicles().filter(
      (v) => v.plateNumber.replace(/\s+/g, '').toUpperCase() === normalized,
    );
    if (matches.length === 0) return null;

    let visitsThisMonth = 0;
    let visitsThisYear = 0;
    let lastVisit: Date | undefined;
    for (const m of matches) {
      const when = m.entryTime ?? m.createdAt;
      const { sameMonth, sameYear } = monthsBetween(when);
      if (sameMonth) visitsThisMonth++;
      if (sameYear) visitsThisYear++;
      if (!lastVisit || when > lastVisit) lastVisit = when;
    }

    const latest = matches.reduce((acc, m) =>
      (m.entryTime ?? m.createdAt) > (acc.entryTime ?? acc.createdAt) ? m : acc,
    );

    return {
      plateNumber: latest.plateNumber,
      company: latest.ownerOrCompany,
      visitsThisMonth,
      visitsThisYear,
      lastVisit,
      knownDriver: latest.driverName,
      knownType: latest.type,
    };
  }
}
