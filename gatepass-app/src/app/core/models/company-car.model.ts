/**
 * Company fleet vehicle tracked for gate pass mileage (BRD §5.6 extension).
 */
export interface CompanyCar {
  id: string;
  plateNumber: string;
  make: string;
  model?: string;
  color?: string;
  department?: string;
  /** Last recorded odometer reading (km). */
  lastOdometerKm: number;
  active: boolean;
  lastUpdated?: Date;
}
