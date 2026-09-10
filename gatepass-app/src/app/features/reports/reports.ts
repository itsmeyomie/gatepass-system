import { Component, computed, inject, signal } from '@angular/core';

import { DatePipe } from '@angular/common';

import { FormsModule } from '@angular/forms';

import {

  ReportService,

  SupplierVisitRow,

  VehicleFrequencyRow,

} from '../../core/services/report.service';

import { ExportService, ExportColumn } from '../../core/services/export.service';

import { AuthService } from '../../core/services/auth.service';

import { ToastService } from '../../core/services/toast.service';

import { REPORT_TEMPLATES, ReportTemplate } from '../../core/models/report-template.model';

import { BarChart } from '../../shared/charts/bar-chart';

import { LineChart } from '../../shared/charts/line-chart';



type ReportTab = ReportTemplate['category'];



@Component({

  selector: 'app-reports',

  imports: [DatePipe, FormsModule, BarChart, LineChart],

  templateUrl: './reports.html',

  styleUrl: './reports.scss',

})

export class Reports {

  private readonly reports = inject(ReportService);

  private readonly exporter = inject(ExportService);

  private readonly auth = inject(AuthService);

  private readonly toast = inject(ToastService);



  readonly templates = REPORT_TEMPLATES;

  readonly tab = signal<ReportTab>('Daily');



  startDate = this.toInputDate(new Date(Date.now() - 30 * 86400000));

  endDate = this.toInputDate(new Date());



  readonly daily = computed(() => this.reports.daily(new Date(this.endDate)));

  readonly monthly = computed(() => this.reports.monthly(new Date(this.endDate)));

  readonly annual = computed(() => this.reports.annual(new Date(this.endDate)));

  readonly vehicleFrequency = computed(() => this.reports.vehicleFrequency());

  readonly supplierVisits = computed(() => this.reports.supplierVisits());



  readonly rangeReport = computed(() =>

    this.reports.rangeReport(new Date(this.startDate), new Date(this.endDate)),

  );



  readonly chartData = computed(() =>

    this.reports.chartDataForRange(new Date(this.startDate), new Date(this.endDate)),

  );

  readonly monthlyDeptLabels = computed(() => this.monthly().departmentVisits.map((d) => d.department));
  readonly monthlyDeptValues = computed(() => this.monthly().departmentVisits.map((d) => d.visits));
  readonly annualVehicleLabels = computed(() => this.annual().mostFrequentVehicles.map((v) => v.plateNumber));
  readonly annualVehicleValues = computed(() => this.annual().mostFrequentVehicles.map((v) => v.visits));
  readonly freqLabels = computed(() => this.vehicleFrequency().slice(0, 10).map((v) => v.plateNumber));
  readonly freqValues = computed(() => this.vehicleFrequency().slice(0, 10).map((v) => v.visits));
  readonly supplierLabels = computed(() => this.supplierVisits().map((s) => s.supplier));
  readonly supplierValues = computed(() => this.supplierVisits().map((s) => s.visits));



  readonly activeTemplate = computed(() =>

    this.templates.find((t) => t.category === this.tab()) ?? this.templates[0],

  );



  readonly dateRangeLabel = computed(

    () => `${new Date(this.startDate).toLocaleDateString()} — ${new Date(this.endDate).toLocaleDateString()}`,

  );



  setTab(t: ReportTab): void {

    this.tab.set(t);

  }



  applyRange(): void {

    this.toast.info(`Report range updated: ${this.dateRangeLabel()}`);

  }



  async exportPdf(): Promise<void> {

    const { meta, columns, rows, file } = this.currentExport();

    await this.exporter.exportToPdf(meta, columns, rows, file);

    this.toast.success('PDF exported with Upstack branding.');

  }



  exportExcel(): void {

    const { meta, columns, rows, file, sheet } = this.currentExport();

    this.exporter.exportToExcel(meta, sheet, columns, rows, file);

    this.toast.success('Excel exported.');

  }



  private currentExport(): {

    meta: { title: string; subtitle: string; dateRange?: string; crystalTemplate?: string; generatedBy?: string };

    columns: ExportColumn<any>[];
    rows: any[];

    file: string;

    sheet: string;

  } {

    const stamp = new Date().toISOString().slice(0, 10);

    const tpl = this.activeTemplate();

    const user = this.auth.currentUser()?.fullName ?? 'System';

    const baseMeta = {

      crystalTemplate: tpl.crystalReportFile,

      generatedBy: user,

      dateRange: this.dateRangeLabel(),

    };



    switch (this.tab()) {

      case 'Daily': {

        const d = this.daily();

        return {

          meta: { ...baseMeta, title: tpl.name, subtitle: `Daily summary for ${d.date}` },

          columns: [

            { header: 'Metric', value: 'metric' },

            { header: 'Value', value: 'value' },

          ],

          rows: [

            { metric: 'Visitors', value: d.visitorsToday },

            { metric: 'Vehicles', value: d.vehiclesToday },

            { metric: 'Pending Approvals', value: d.pendingApprovals },

            { metric: 'Approved', value: d.approvedVisitors },

            { metric: 'Rejected', value: d.rejectedVisitors },

          ],

          file: `daily-report-${stamp}`,

          sheet: 'Daily',

        };

      }

      case 'Monthly': {

        const m = this.monthly();

        return {

          meta: { ...baseMeta, title: tpl.name, subtitle: `${m.totalVisitors} visitors, ${m.vehicleMovements} vehicles` },

          columns: [

            { header: 'Department', value: 'department' },

            { header: 'Visits', value: 'visits' },

          ],

          rows: m.departmentVisits,

          file: `monthly-report-${stamp}`,

          sheet: 'Monthly',

        };

      }

      case 'Annual': {

        const a = this.annual();

        return {

          meta: { ...baseMeta, title: tpl.name, subtitle: `${a.totalVisitors} visitors, ${a.totalVehicleMovements} movements` },

          columns: [

            { header: 'Plate', value: 'plateNumber' },

            { header: 'Company', value: (r: VehicleFrequencyRow) => r.company ?? '' },

            { header: 'Visits', value: 'visits' },

          ],

          rows: a.mostFrequentVehicles,

          file: `annual-report-${stamp}`,

          sheet: 'Annual',

        };

      }

      case 'Vehicle Frequency':

        return {

          meta: { ...baseMeta, title: tpl.name, subtitle: 'All-time vehicle frequency' },

          columns: [

            { header: 'Plate', value: 'plateNumber' },

            { header: 'Company', value: (r: VehicleFrequencyRow) => r.company ?? '' },

            { header: 'Visits', value: 'visits' },

          ],

          rows: this.vehicleFrequency(),

          file: `vehicle-frequency-${stamp}`,

          sheet: 'Vehicles',

        };

      case 'Supplier Visits':

        return {

          meta: { ...baseMeta, title: tpl.name, subtitle: 'Supplier visit totals' },

          columns: [

            { header: 'Supplier', value: 'supplier' },

            { header: 'Visits', value: 'visits' },

            { header: 'Last Visit', value: (r: SupplierVisitRow) => (r.lastVisit ? new Date(r.lastVisit).toLocaleDateString() : '') },

          ],

          rows: this.supplierVisits(),

          file: `supplier-visits-${stamp}`,

          sheet: 'Suppliers',

        };

      case 'Custom Range': {

        const r = this.rangeReport();

        return {

          meta: { ...baseMeta, title: tpl.name, subtitle: `${r.visitors} visitors, ${r.vehicles} vehicles in range` },

          columns: [

            { header: 'Department', value: 'department' },

            { header: 'Visits', value: 'visits' },

          ],

          rows: r.departmentVisits,

          file: `custom-range-${stamp}`,

          sheet: 'CustomRange',

        };

      }

    }

  }



  private toInputDate(d: Date): string {

    return d.toISOString().slice(0, 10);

  }

}


