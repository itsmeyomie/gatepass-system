import { Injectable, computed, inject } from '@angular/core';
import { DataStoreService } from './data-store.service';
import {
  DashboardStats,
  FrequentVehicle,
  FrequentVisitor,
  VehicleStatus,
  VisitStatus,
} from '../models';

function isToday(date?: Date): boolean {
  if (!date) return false;
  const d = new Date(date);
  const now = new Date();
  return (
    d.getDate() === now.getDate() &&
    d.getMonth() === now.getMonth() &&
    d.getFullYear() === now.getFullYear()
  );
}

/**
 * Real-time dashboard metrics (BRD §7).
 * Exposed as computed signals so tiles update instantly as data changes.
 */
@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly store = inject(DataStoreService);

  readonly stats = computed<DashboardStats>(() => {
    const visitors = this.store.visitors();
    const vehicles = this.store.vehicles();
    return {
      visitorsInside: visitors.filter((v) => v.status === VisitStatus.Approved && v.checkInTime && !v.checkOutTime).length,
      vehiclesInside: vehicles.filter((v) => v.status === VehicleStatus.Inside).length,
      visitorsToday: visitors.filter((v) => isToday(v.createdAt)).length,
      vehiclesToday: vehicles.filter((v) => isToday(v.entryTime ?? v.createdAt)).length,
      pendingApprovals: visitors.filter((v) => v.status === VisitStatus.Pending).length,
      rejectedRequests: visitors.filter((v) => v.status === VisitStatus.Rejected).length,
    };
  });

  readonly frequentVisitors = computed<FrequentVisitor[]>(() => {
    const map = new Map<string, FrequentVisitor>();
    for (const v of this.store.visitors()) {
      const key = v.fullName;
      const existing = map.get(key);
      if (existing) {
        existing.visits += 1;
      } else {
        map.set(key, { name: v.fullName, company: v.company, visits: 1 });
      }
    }
    return [...map.values()].sort((a, b) => b.visits - a.visits).slice(0, 5);
  });

  readonly frequentVehicles = computed<FrequentVehicle[]>(() => {
    const map = new Map<string, FrequentVehicle>();
    for (const v of this.store.vehicles()) {
      const existing = map.get(v.plateNumber);
      if (existing) {
        existing.visits += 1;
      } else {
        map.set(v.plateNumber, { plateNumber: v.plateNumber, company: v.ownerOrCompany, visits: 1 });
      }
    }
    return [...map.values()].sort((a, b) => b.visits - a.visits).slice(0, 5);
  });
}
