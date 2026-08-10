import { Component, computed, inject, signal } from '@angular/core';

import { DatePipe, DecimalPipe } from '@angular/common';

import { FormsModule } from '@angular/forms';

import { GatePassService } from '../../../core/services/gate-pass.service';

import { DepartmentService } from '../../../core/services/department.service';

import { CompanyCarService } from '../../../core/services/company-car.service';

import { EmployeeService } from '../../../core/services/employee.service';

import { DataStoreService } from '../../../core/services/data-store.service';

import { AuthService } from '../../../core/services/auth.service';

import { ToastService } from '../../../core/services/toast.service';

import { StatusBadge } from '../../../shared/status-badge/status-badge';
import { ImageCapturePanel } from '../../../shared/image-capture-panel/image-capture-panel';

import {

  AssetCategory,

  GatePass,

  GatePassType,

  MileageEvent,

  MileageRecord,

} from '../../../core/models';



@Component({

  selector: 'app-gate-pass-list',

  imports: [DatePipe, DecimalPipe, FormsModule, StatusBadge, ImageCapturePanel],

  templateUrl: './gate-pass-list.html',

  styleUrl: './gate-pass-list.scss',

})

export class GatePassList {
  readonly passService = inject(GatePassService);

  private readonly deptApi = inject(DepartmentService);

  private readonly fleetApi = inject(CompanyCarService);

  private readonly employeeApi = inject(EmployeeService);

  private readonly store = inject(DataStoreService);

  private readonly auth = inject(AuthService);

  private readonly toast = inject(ToastService);



  readonly issueTypes = [

    GatePassType.Visitor,

    GatePassType.Employee,

    GatePassType.CompanyCar,

    GatePassType.Asset,

  ];

  readonly assetCategories = Object.values(AssetCategory);

  readonly tabs = ['All', ...this.issueTypes];

  readonly tab = signal<string>('All');

  readonly showForm = signal(false);

  readonly exitMileagePassId = signal<string | null>(null);
  readonly exitMileageKm = signal<number | null>(null);
  readonly exitPhotoUrl = signal<string | null>(null);



  readonly canManage = computed(() => this.auth.can('gatePasses'));

  readonly departments = this.deptApi.activeDepartmentNames;

  readonly companyCars = this.fleetApi.activeFleet;

  readonly employees = this.employeeApi.employees;

  readonly visitors = computed(() =>

    [...this.store.visitors()].sort(

      (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),

    ),

  );



  readonly gatePassType = GatePassType;

  readonly mileageEvent = MileageEvent;



  model = this.blank();



  readonly passes = computed(() => {

    const t = this.tab();

    const list = [...this.passService.gatePasses()].sort(

      (a, b) => b.issuedAt.getTime() - a.issuedAt.getTime(),

    );

    return t === 'All' ? list : list.filter((p) => p.type === t);

  });



  setTab(t: string): void {

    this.tab.set(t);

  }



  toggleForm(): void {

    this.showForm.update((v) => !v);

    if (!this.showForm()) {

      this.model = this.blank();

    }

  }



  onPassTypeChange(): void {

    this.model.visitorId = '';

    this.model.employeeId = '';

    this.model.companyCarId = '';

    this.model.holderName = '';

    this.model.department = '';

    this.model.plateNumber = '';

    this.model.driverName = '';

    this.model.entryMileage = null;

  }



  onVisitorSelect(): void {

    const visitor = this.visitors().find((v) => v.id === this.model.visitorId);

    if (!visitor) return;

    this.model.holderName = visitor.fullName;

    this.model.department = visitor.department;

    this.model.referenceId = visitor.id;

  }



  onEmployeeSelect(): void {

    const employee = this.employees().find((e) => e.id === this.model.employeeId);

    if (!employee) return;

    this.model.holderName = employee.name;

    this.model.department = employee.department;

    this.model.referenceId = employee.id;

  }



  onCompanyCarSelect(): void {

    const car = this.companyCars().find((c) => c.id === this.model.companyCarId);

    if (!car) return;

    this.model.plateNumber = car.plateNumber;

    this.model.department = car.department ?? '';

    this.model.referenceId = car.id;

    this.model.entryMileage = car.lastOdometerKm;

  }



  selectedFleetHint(): string {

    const car = this.companyCars().find((c) => c.id === this.model.companyCarId);

    return car ? `Last recorded: ${car.lastOdometerKm.toLocaleString()} km` : '';

  }



  create(): void {

    if (!this.model.authorizedBy?.trim()) {

      this.toast.warning('Authorized by is required.');

      return;

    }



    if (this.model.type === GatePassType.Visitor) {

      if (!this.model.holderName?.trim() || !this.model.department) {

        this.toast.warning('Select a visitor or enter name and department.');

        return;

      }

    }



    if (this.model.type === GatePassType.Employee) {

      if (!this.model.employeeId) {

        this.toast.warning('Select an employee.');

        return;

      }

    }



    if (this.model.type === GatePassType.CompanyCar) {

      if (!this.model.companyCarId || !this.model.driverName?.trim()) {

        this.toast.warning('Select a company car and enter the driver name.');

        return;

      }

      if (this.model.entryMileage == null || this.model.entryMileage < 0) {

        this.toast.warning('Enter the entry odometer reading (km).');

        return;

      }

      const car = this.companyCars().find((c) => c.id === this.model.companyCarId);

      if (car && this.model.entryMileage < car.lastOdometerKm) {

        this.toast.warning(

          `Entry mileage cannot be less than last recorded (${car.lastOdometerKm} km).`,

        );

        return;

      }

    }



    const isAsset = this.model.type === GatePassType.Asset;

    if (isAsset && !this.model.holderName?.trim()) {

      this.toast.warning('Holder name is required for asset passes.');

      return;

    }



    const recordedBy = this.auth.currentUser()?.fullName ?? 'System';

    const mileageLogs =

      this.model.type === GatePassType.CompanyCar

        ? [

            {

              id: 'ml_' + Math.random().toString(36).slice(2, 8),

              event: MileageEvent.Entry,

              odometerKm: this.model.entryMileage!,

              recordedAt: new Date(),

              recordedBy,

            },

          ]

        : undefined;



    this.passService.create({

      type: this.model.type,

      holderName: this.model.holderName,

      referenceId: this.model.referenceId || undefined,

      department: this.model.department || undefined,

      destination: this.model.destination || undefined,

      authorizedBy: this.model.authorizedBy,

      plateNumber: this.model.plateNumber || undefined,

      driverName: this.model.driverName || undefined,

      mileageLogs,

      assets:

        isAsset && this.model.assetName

          ? [

              {

                id: 'as_' + Math.random().toString(36).slice(2, 8),

                name: this.model.assetName,

                category: this.model.assetCategory,

                serialNumber: this.model.assetSerial || undefined,

                companyOwned: this.model.companyOwned,

              },

            ]

          : undefined,

    });



    this.model = this.blank();

    this.showForm.set(false);

    this.toast.success('Gate pass issued.');

  }



  openExitMileage(pass: GatePass): void {
    const lastEntry = this.passService.lastEntryMileage(pass);
    this.exitMileagePassId.set(pass.id);
    this.exitMileageKm.set(lastEntry ?? null);
    this.exitPhotoUrl.set(null);
  }

  cancelExitMileage(): void {
    this.exitMileagePassId.set(null);
    this.exitMileageKm.set(null);
    this.exitPhotoUrl.set(null);
  }

  readonly exitPassEntryKm = computed(() => {
    const id = this.exitMileagePassId();
    if (!id) return null;
    const pass = this.passService.gatePasses().find((p) => p.id === id);
    return pass ? (this.passService.lastEntryMileage(pass) ?? null) : null;
  });

  onExitPhotoCaptured(dataUrl: string): void {
    this.exitPhotoUrl.set(dataUrl);
  }

  cumulativeKmForPass(pass: GatePass): number {
    if (!pass.referenceId) return 0;
    return this.fleetApi.cumulativeTripKm(pass.referenceId);
  }



  async confirmExitMileage(): Promise<void> {

    const passId = this.exitMileagePassId();

    const km = this.exitMileageKm();

    if (!passId || km == null || km < 0) {

      this.toast.warning('Enter a valid exit odometer reading.');

      return;

    }



    const pass = this.passService.gatePasses().find((p) => p.id === passId);

    const lastEntry = pass ? this.passService.lastEntryMileage(pass) : undefined;

    if (lastEntry != null && km < lastEntry) {

      this.toast.warning(`Exit mileage must be at least ${lastEntry} km (entry reading).`);

      return;

    }



    const recordedBy = this.auth.currentUser()?.fullName ?? 'System';

    const ok = await this.passService.recordExitMileage(passId, km, recordedBy, {
      odometerPhotoUrl: this.exitPhotoUrl() ?? undefined,
      capturedPlateNumber: pass?.plateNumber,
    });

    if (!ok) {

      this.toast.error('Could not record exit mileage.');

      return;

    }



    this.cancelExitMileage();

    this.toast.success('Exit mileage recorded. Gate pass closed.');

  }



  markReturned(id: string): void {

    this.passService.markReturned(id);

    this.toast.success('Gate pass marked as returned.');

  }



  revoke(id: string): void {

    this.passService.revoke(id);

    this.toast.warning('Gate pass revoked.');

  }



  isAwaitingExit(pass: GatePass): boolean {

    return this.passService.isAwaitingExit(pass);

  }



  lastEntryKm(pass: GatePass): number | undefined {

    return this.passService.lastEntryMileage(pass);

  }



  sortedMileageLogs(pass: GatePass): MileageRecord[] {

    return [...(pass.mileageLogs ?? [])].sort(

      (a, b) => a.recordedAt.getTime() - b.recordedAt.getTime(),

    );

  }



  private blank() {

    return {

      type: GatePassType.Visitor,

      visitorId: '',

      employeeId: '',

      companyCarId: '',

      referenceId: '',

      holderName: '',

      department: '',

      destination: '',

      plateNumber: '',

      driverName: '',

      entryMileage: null as number | null,

      authorizedBy: this.auth?.currentUser()?.fullName ?? '',

      assetName: '',

      assetCategory: AssetCategory.Laptop,

      assetSerial: '',

      companyOwned: true,

    };

  }

}


