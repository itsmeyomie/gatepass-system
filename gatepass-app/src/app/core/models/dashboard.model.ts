/**
 * Real-time dashboard metrics (BRD §7 - Dashboard Requirements).
 */
export interface DashboardStats {
  visitorsInside: number;
  vehiclesInside: number;
  visitorsToday: number;
  vehiclesToday: number;
  pendingApprovals: number;
  rejectedRequests: number;
}

export interface FrequentVisitor {
  name: string;
  company?: string;
  visits: number;
}

export interface FrequentVehicle {
  plateNumber: string;
  company?: string;
  visits: number;
}
