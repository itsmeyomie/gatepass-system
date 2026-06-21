export enum VehicleType {
  Car = 'Car',
  Truck = 'Truck',
  Van = 'Van',
  Motorcycle = 'Motorcycle',
  Bus = 'Bus',
  Other = 'Other',
}

export enum VehicleStatus {
  Inside = 'Inside',
  Exited = 'Exited',
}

/**
 * Vehicle movement record (BRD §5.3 - Vehicle Management).
 */
export interface Vehicle {
  id: string;
  /** Registration / number plate, e.g. "KDP 192V". */
  plateNumber: string;
  type: VehicleType;
  make?: string;
  color?: string;
  ownerOrCompany: string;
  driverName: string;
  driverPhone?: string;
  driverIdNumber?: string;
  purpose: string;
  /** Data-URL or storage URL of the captured vehicle photograph. */
  photoUrl?: string;
  status: VehicleStatus;
  entryTime?: Date;
  exitTime?: Date;
  registeredBy: string;
  createdAt: Date;
}

/**
 * Aggregated history surfaced by the AI plate recognition module (BRD §5.4).
 */
export interface VehicleHistory {
  plateNumber: string;
  company?: string;
  visitsThisMonth: number;
  visitsThisYear: number;
  lastVisit?: Date;
  knownDriver?: string;
  knownType?: VehicleType;
}
