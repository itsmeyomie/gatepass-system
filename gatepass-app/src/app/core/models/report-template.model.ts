/** Crystal Reports template registry — each web report maps to an .rpt template. */
export interface ReportTemplate {
  id: string;
  name: string;
  description: string;
  crystalReportFile: string;
  category: 'Daily' | 'Monthly' | 'Annual' | 'Vehicle Frequency' | 'Supplier Visits' | 'Custom Range';
}

export const REPORT_TEMPLATES: ReportTemplate[] = [
  {
    id: 'daily',
    name: 'Daily Gate Activity',
    description: 'Visitors, vehicles, approvals for a selected day',
    crystalReportFile: 'CR_Dessra_DailyGateActivity.rpt',
    category: 'Daily',
  },
  {
    id: 'monthly',
    name: 'Monthly Department Summary',
    description: 'Department visits and vehicle movements by month',
    crystalReportFile: 'CR_Dessra_MonthlyDepartment.rpt',
    category: 'Monthly',
  },
  {
    id: 'annual',
    name: 'Annual Overview',
    description: 'Year totals, top suppliers and frequent vehicles',
    crystalReportFile: 'CR_Dessra_AnnualOverview.rpt',
    category: 'Annual',
  },
  {
    id: 'vehicle-frequency',
    name: 'Vehicle Frequency',
    description: 'Visit counts per registration plate',
    crystalReportFile: 'CR_Dessra_VehicleFrequency.rpt',
    category: 'Vehicle Frequency',
  },
  {
    id: 'supplier-visits',
    name: 'Supplier Visits',
    description: 'Supplier visit totals and last visit dates',
    crystalReportFile: 'CR_Dessra_SupplierVisits.rpt',
    category: 'Supplier Visits',
  },
  {
    id: 'custom-range',
    name: 'Custom Date Range',
    description: 'All activity between two dates',
    crystalReportFile: 'CR_Dessra_CustomRange.rpt',
    category: 'Custom Range',
  },
];
