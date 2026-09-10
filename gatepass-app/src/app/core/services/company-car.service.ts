import { DestroyRef, Injectable, computed, effect, inject } from '@angular/core';
import {
  Firestore,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from '@angular/fire/firestore';
import { DataStoreService } from './data-store.service';
import { OrgContextService } from './org-context.service';
import { CompanyCar, GatePassType } from '../models';
import { environment } from '../../../environments/environment';
import { firestoreDate } from '../utils/firestore-mapper';
import { orgCollection, orgDoc } from '../utils/org-path.util';

const DEFAULT_FLEET: Omit<CompanyCar, 'id'>[] = [
  { plateNumber: 'KDA 100D', make: 'Toyota', model: 'Hilux', color: 'White', department: 'Operations', lastOdometerKm: 45230, active: true },
  { plateNumber: 'KDB 220X', make: 'Nissan', model: 'Navara', color: 'Silver', department: 'Procurement', lastOdometerKm: 78120, active: true },
  { plateNumber: 'KDC 445M', make: 'Isuzu', model: 'D-Max', color: 'Blue', department: 'Warehouse', lastOdometerKm: 120450, active: true },
];

@Injectable({ providedIn: 'root' })
export class CompanyCarService {
  private readonly store = inject(DataStoreService);
  private readonly firestore = inject(Firestore, { optional: true });
  private readonly orgContext = inject(OrgContextService);
  private readonly destroyRef = inject(DestroyRef);

  readonly companyCars = this.store.companyCars;

  readonly activeFleet = computed(() =>
    this.companyCars()
      .filter((c) => c.active)
      .sort((a, b) => a.plateNumber.localeCompare(b.plateNumber)),
  );

  private unsubCars: (() => void) | null = null;
  private fleetBootstrapped = false;

  constructor() {
    effect(() => {
      const orgId = this.orgContext.orgId();
      this.stopFirestoreListener();
      if (this.useFirestore() && orgId) {
        void this.bootstrapFleetIfEmpty(orgId);
        this.startFirestoreListener(orgId);
      }
    });
    this.destroyRef.onDestroy(() => this.stopFirestoreListener());
  }

  getById(id: string): CompanyCar | undefined {
    return this.companyCars().find((c) => c.id === id);
  }

  findByPlate(plate: string): CompanyCar | undefined {
    const normalized = this.normalizePlate(plate);
    return this.companyCars().find((c) => this.normalizePlate(c.plateNumber) === normalized);
  }

  platesMatch(expected: string, captured: string): boolean {
    return this.normalizePlate(expected) === this.normalizePlate(captured);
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

  async updateLastOdometer(id: string, odometerKm: number): Promise<void> {
    this.store.companyCars.update((list) =>
      list.map((c) =>
        c.id === id ? { ...c, lastOdometerKm: odometerKm, lastUpdated: new Date() } : c,
      ),
    );
    const orgId = this.orgContext.orgId();
    if (this.useFirestore() && this.firestore && orgId) {
      await updateDoc(orgDoc(this.firestore, orgId, 'companyCars', id), {
        lastOdometerKm: odometerKm,
        lastUpdated: serverTimestamp(),
      });
    }
  }

  private useFirestore(): boolean {
    return (
      !environment.useMockData &&
      !environment.testMode &&
      !!this.firestore &&
      environment.firebase.apiKey !== 'YOUR_API_KEY'
    );
  }

  private normalizePlate(plate: string): string {
    return plate.toUpperCase().replace(/\s+/g, ' ').trim();
  }

  private async bootstrapFleetIfEmpty(orgId: string): Promise<void> {
    if (!this.firestore || this.fleetBootstrapped) return;
    const snap = await getDocs(query(orgCollection(this.firestore, orgId, 'companyCars'), limit(1)));
    if (snap.empty) {
      const ids = ['cc1', 'cc2', 'cc3'];
      for (let i = 0; i < DEFAULT_FLEET.length; i++) {
        const car = DEFAULT_FLEET[i];
        await setDoc(orgDoc(this.firestore, orgId, 'companyCars', ids[i]), {
          ...car,
          lastUpdated: serverTimestamp(),
          createdAt: serverTimestamp(),
        });
      }
    }
    this.fleetBootstrapped = true;
  }

  private startFirestoreListener(orgId: string): void {
    if (!this.firestore) return;
    const q = query(orgCollection(this.firestore, orgId, 'companyCars'), orderBy('plateNumber', 'asc'));
    this.unsubCars = onSnapshot(q, (snap) => {
      const list = snap.docs.map((d) => this.mapCar(d.id, d.data() as Record<string, unknown>));
      this.store.companyCars.set(list);
    });
  }

  private stopFirestoreListener(): void {
    this.unsubCars?.();
    this.unsubCars = null;
  }

  private mapCar(id: string, data: Record<string, unknown>): CompanyCar {
    return {
      id,
      plateNumber: (data['plateNumber'] as string) ?? '',
      make: (data['make'] as string) ?? '',
      model: (data['model'] as string) || undefined,
      color: (data['color'] as string) || undefined,
      department: (data['department'] as string) || undefined,
      lastOdometerKm: (data['lastOdometerKm'] as number) ?? 0,
      active: (data['active'] as boolean) ?? true,
      lastUpdated: data['lastUpdated'] ? firestoreDate(data['lastUpdated']) : undefined,
    };
  }
}
