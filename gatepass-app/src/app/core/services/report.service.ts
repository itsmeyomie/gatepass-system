import { Injectable, inject } from '@angular/core';
import { DataStoreService } from './data-store.service';
import { VehicleStatus, VisitStatus } from '../models';

export interface VehicleFrequencyRow {
  plateNumber: string;
  company?: string;
  visits: number;
}

export interface SupplierVisitRow {
  supplier: string;
  visits: number;
  lastVisit?: Date;
}

export interface DepartmentVisitRow {
  department: string;
  visits: number;
}

export interface DailyReport {
  date: string;
  visitorsToday: number;
  vehiclesToday: number;
  pendingApprovals: number;
  approvedVisitors: number;
  rejectedVisitors: number;
}

export interface MonthlyReport {
  vehicleMovements: number;
  totalVisitors: number;
  departmentVisits: DepartmentVisitRow[];
  supplierVisits: SupplierVisitRow[];
}

export interface AnnualReport {
  totalVisitors: number;
  totalVehicleMovements: number;
  topSuppliers: SupplierVisitRow[];
  mostFrequentVehicles: VehicleFrequencyRow[];
}

function inDateRange(date: Date, start: Date, end: Date): boolean {
  const t = date.getTime();
  const s = new Date(start).setHours(0, 0, 0, 0);
  const e = new Date(end).setHours(23, 59, 59, 999);
  return t >= s && t <= e;
}

function isSameDay(a: Date, b: Date): boolean {
  return a.getDate() === b.getDate() && a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();
}
function isSameMonth(a: Date, b: Date): boolean {
  return a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();
}
function isSameYear(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear();
}

/**
 * Reporting & analytics aggregations (BRD §6).
 */
@Injectable({ providedIn: 'root' })
export class ReportService {
  private readonly store = inject(DataStoreService);

  daily(date = new Date()): DailyReport {
    const visitors = this.store.visitors().filter((v) => isSameDay(new Date(v.createdAt), date));
    const vehicles = this.store.vehicles().filter((v) => isSameDay(new Date(v.entryTime ?? v.createdAt), date));
    return {
      date: date.toLocaleDateString(),
      visitorsToday: visitors.length,
      vehiclesToday: vehicles.length,
      pendingApprovals: visitors.filter((v) => v.status === VisitStatus.Pending).length,
      approvedVisitors: visitors.filter((v) => v.status === VisitStatus.Approved || v.status === VisitStatus.CheckedOut).length,
      rejectedVisitors: visitors.filter((v) => v.status === VisitStatus.Rejected).length,
    };
  }

  monthly(date = new Date()): MonthlyReport {
    const visitors = this.store.visitors().filter((v) => isSameMonth(new Date(v.createdAt), date));
    const vehicles = this.store.vehicles().filter((v) => isSameMonth(new Date(v.entryTime ?? v.createdAt), date));

    const deptMap = new Map<string, number>();
    for (const v of visitors) {
      deptMap.set(v.department, (deptMap.get(v.department) ?? 0) + 1);
    }

    return {
      vehicleMovements: vehicles.length,
      totalVisitors: visitors.length,
      departmentVisits: [...deptMap.entries()]
        .map(([department, visits]) => ({ department, visits }))
        .sort((a, b) => b.visits - a.visits),
      supplierVisits: this.supplierVisits(),
    };
  }

  annual(date = new Date()): AnnualReport {
    const visitors = this.store.visitors().filter((v) => isSameYear(new Date(v.createdAt), date));
    const vehicles = this.store.vehicles().filter((v) => isSameYear(new Date(v.entryTime ?? v.createdAt), date));
    return {
      totalVisitors: visitors.length,
      totalVehicleMovements: vehicles.length,
      topSuppliers: this.supplierVisits().slice(0, 5),
      mostFrequentVehicles: this.vehicleFrequency().slice(0, 5),
    };
  }

  /** Vehicle Frequency Report (BRD §6) — e.g. "KDP 192V – 143 Visits". */
  vehicleFrequency(): VehicleFrequencyRow[] {
    const map = new Map<string, VehicleFrequencyRow>();
    for (const v of this.store.vehicles()) {
      const existing = map.get(v.plateNumber);
      if (existing) existing.visits += 1;
      else map.set(v.plateNumber, { plateNumber: v.plateNumber, company: v.ownerOrCompany, visits: 1 });
    }
    return [...map.values()].sort((a, b) => b.visits - a.visits);
  }

  /** Supplier Visit Report (BRD §6) — e.g. "ABC Suppliers – 67 Visits". */
  supplierVisits(): SupplierVisitRow[] {
    return this.store
      .suppliers()
      .map((s) => ({ supplier: s.name, visits: s.totalVisits, lastVisit: s.lastVisit }))
      .sort((a, b) => b.visits - a.visits);
  }

  vehiclesInside(): number {
    return this.store.vehicles().filter((v) => v.status === VehicleStatus.Inside).length;
  }

  /** Custom date range report data. */
  rangeReport(start: Date, end: Date): {
    visitors: number;
    vehicles: number;
    approvalsPending: number;
    departmentVisits: DepartmentVisitRow[];
    dailyTrend: { date: string; visitors: number; vehicles: number }[];
    vehicleFrequency: VehicleFrequencyRow[];
  } {
    const visitors = this.store.visitors().filter((v) =>
      inDateRange(new Date(v.createdAt), start, end),
    );
    const vehicles = this.store.vehicles().filter((v) =>
      inDateRange(new Date(v.entryTime ?? v.createdAt), start, end),
    );

    const deptMap = new Map<string, number>();
    for (const v of visitors) {
      deptMap.set(v.department, (deptMap.get(v.department) ?? 0) + 1);
    }

    const dayMap = new Map<string, { visitors: number; vehicles: number }>();
    for (const v of visitors) {
      const key = new Date(v.createdAt).toLocaleDateString();
      const row = dayMap.get(key) ?? { visitors: 0, vehicles: 0 };
      row.visitors++;
      dayMap.set(key, row);
    }
    for (const v of vehicles) {
      const key = new Date(v.entryTime ?? v.createdAt).toLocaleDateString();
      const row = dayMap.get(key) ?? { visitors: 0, vehicles: 0 };
      row.vehicles++;
      dayMap.set(key, row);
    }

    const plateMap = new Map<string, VehicleFrequencyRow>();
    for (const v of vehicles) {
      const existing = plateMap.get(v.plateNumber);
      if (existing) existing.visits += 1;
      else plateMap.set(v.plateNumber, { plateNumber: v.plateNumber, company: v.ownerOrCompany, visits: 1 });
    }

    return {
      visitors: visitors.length,
      vehicles: vehicles.length,
      approvalsPending: visitors.filter((v) => v.status === VisitStatus.Pending).length,
      departmentVisits: [...deptMap.entries()]
        .map(([department, visits]) => ({ department, visits }))
        .sort((a, b) => b.visits - a.visits),
      dailyTrend: [...dayMap.entries()]
        .map(([date, counts]) => ({ date, ...counts }))
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()),
      vehicleFrequency: [...plateMap.values()].sort((a, b) => b.visits - a.visits),
    };
  }

  chartDataForRange(start: Date, end: Date): {
    deptLabels: string[];
    deptValues: number[];
    trendLabels: string[];
    visitorTrend: number[];
    vehicleTrend: number[];
  } {
    const r = this.rangeReport(start, end);
    return {
      deptLabels: r.departmentVisits.map((d) => d.department),
      deptValues: r.departmentVisits.map((d) => d.visits),
      trendLabels: r.dailyTrend.map((d) => d.date),
      visitorTrend: r.dailyTrend.map((d) => d.visitors),
      vehicleTrend: r.dailyTrend.map((d) => d.vehicles),
    };
  }
}
