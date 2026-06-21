import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DashboardService } from '../../core/services/dashboard.service';
import { ReportService } from '../../core/services/report.service';
import { AuthService } from '../../core/services/auth.service';
import { BarChart } from '../../shared/charts/bar-chart';
import { LineChart } from '../../shared/charts/line-chart';
import { CompanyCarMileage } from './company-car-mileage/company-car-mileage';

@Component({
  selector: 'app-dashboard',
  imports: [RouterLink, BarChart, LineChart, CompanyCarMileage],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss',
})
export class Dashboard {
  private readonly dashboard = inject(DashboardService);
  private readonly reports = inject(ReportService);
  readonly auth = inject(AuthService);

  readonly stats = this.dashboard.stats;
  readonly frequentVisitors = this.dashboard.frequentVisitors;
  readonly frequentVehicles = this.dashboard.frequentVehicles;
  readonly user = this.auth.currentUser;

  readonly firstName = computed(() => {
    const name = this.user()?.fullName ?? '';
    return name.split(' ')[0] || 'there';
  });

  readonly canRegisterVisitor = computed(() => this.auth.can('visitors.register'));
  readonly canManageDepartments = computed(() => this.auth.can('departments.manage'));
  readonly canManageGatePasses = computed(() => this.auth.can('gatePasses'));
  readonly canViewReports = computed(() => this.auth.can('reports'));
  readonly canViewVisitors = computed(() => this.auth.can('visitors.list'));
  readonly canViewVehicles = computed(() => this.auth.can('vehicles.list'));

  readonly vehicleFrequency = this.reports.vehicleFrequency().slice(0, 5);

  readonly trendData = computed(() => {
    const end = new Date();
    const start = new Date(Date.now() - 14 * 86400000);
    return this.reports.chartDataForRange(start, end);
  });

  readonly deptChart = computed(() => {
    const m = this.reports.monthly();
    return {
      labels: m.departmentVisits.map((d) => d.department),
      values: m.departmentVisits.map((d) => d.visits),
    };
  });
}