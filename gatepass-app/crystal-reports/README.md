# Dessra Smart Gate — Crystal Reports Templates

Each web report in the app maps to a Crystal Reports template (.rpt file).

| Web Report | Crystal Template | Description |
|------------|------------------|-------------|
| Daily Gate Activity | `CR_Dessra_DailyGateActivity.rpt` | Daily visitors, vehicles, approvals |
| Monthly Department Summary | `CR_Dessra_MonthlyDepartment.rpt` | Department visits by month |
| Annual Overview | `CR_Dessra_AnnualOverview.rpt` | Year totals and rankings |
| Vehicle Frequency | `CR_Dessra_VehicleFrequency.rpt` | Visits per plate |
| Supplier Visits | `CR_Dessra_SupplierVisits.rpt` | Supplier totals |
| Custom Date Range | `CR_Dessra_CustomRange.rpt` | Arbitrary date range |

## Web app (now)

- Reports render in-browser with **Dessra logo**, charts, and date range filters
- **Export PDF** and **Export Excel** include logo, company name, Crystal template ID, and date range

## Crystal Reports Server (production)

To render native `.rpt` files:

1. Install SAP Crystal Reports / Crystal Reports Server
2. Place `.rpt` templates in this folder with matching names above
3. Connect data source to Firestore or your SQL backend
4. Embed logo: `public/assets/dessra-logo.png`

The web **Report Catalog** shows the linked Crystal template for each report type.
