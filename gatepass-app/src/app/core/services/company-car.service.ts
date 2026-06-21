import { Injectable, computed, inject } from '@angular/core';
import { DataStoreService } from './data-store.service';
import { CompanyCar, GatePassType } from '../models';

@Injectable({ providedIn: 'root' })
export class CompanyCarService {
  private readonly store = inject(DataStoreService);

  readonly companyCars = this.store.companyCars;

  readonly activeFleet = computed(() =>
    this.companyCars()
      .filter((c) => c.active)
      .sort((a, b) => a.plateNumber.localeCompare(b.plateNumber)),
  );

  getById(id: string): CompanyCar | undefined {
    return this.companyCars().find((c) => c.id === id);
  }

  /** Sum of all recorded trip distances for a fleet vehicle. */
  cumulativeTripKm(carId: string): number {
    let total = 0;
    for (const pass of this.store.gatePasses()) {
      if (pass.referenceId !== carId || pass.type !== GatePassType.CompanyCar) continue;
      for (const log of pass.mileageLogs ?? []) {
        if (log.tripKm != null) total += log.tripKm;
      }
    }
    return Math.round(total * 10) / 10;
  }

  updateLastOdometer(id: string, odometerKm: number): void {
    this.store.companyCars.update((list) =>
      list.map((c) => (c.id === id ? { ...c, lastOdometerKm: odometerKm } : c)),
    );
  }
}
