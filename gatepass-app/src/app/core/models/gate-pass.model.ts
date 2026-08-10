/**
 * Gate pass management (BRD §5.6).
 */
export enum GatePassType {
  Visitor = 'Visitor',
  Employee = 'Employee',
  CompanyCar = 'Company Car',
  Asset = 'Asset',
}

export enum GatePassStatus {
  Active = 'Active',
  Returned = 'Returned',
  Expired = 'Expired',
  Revoked = 'Revoked',
}

export enum MileageEvent {
  Entry = 'Entry',
  Exit = 'Exit',
}

export enum AssetCategory {
  Laptop = 'Laptop',
  Printer = 'Printer',
  Equipment = 'Equipment',
  Other = 'Other',
}

/**
 * Asset carried in/out under an asset pass (BRD §5.6 - Asset Passes).
 */
export interface Asset {
  id: string;
  name: string;
  category: AssetCategory;
  serialNumber?: string;
  /** True if this is a company-owned asset. */
  companyOwned: boolean;
  description?: string;
}

/** Odometer reading logged when a company car enters or exits the gate. */
export interface MileageRecord {
  id: string;
  event: MileageEvent;
  odometerKm: number;
  recordedAt: Date;
  recordedBy: string;
  /** Distance driven since the matching entry (set on exit). */
  tripKm?: number;
  /** Plate number captured at gate (OCR or manual). */
  capturedPlateNumber?: string;
  /** Plate photo URL (Cloudinary or data URL). */
  platePhotoUrl?: string;
  /** Odometer dashboard photo URL (Cloudinary or data URL). */
  odometerPhotoUrl?: string;
  /** @deprecated Use odometerPhotoUrl */
  photoDataUrl?: string;
}

export interface GatePass {
  id: string;
  passNumber: string;
  type: GatePassType;
  /** Person the pass is issued to (visitor or staff). */
  holderName: string;
  /** Linked visitor, employee, or company car id. */
  referenceId?: string;
  department?: string;
  destination?: string;
  /** Company car plate (Company Car passes). */
  plateNumber?: string;
  /** Driver when issuing a company car pass. */
  driverName?: string;
  /** Entry/exit odometer logs for company cars. */
  mileageLogs?: MileageRecord[];
  /** Authorizing officer / approval information. */
  authorizedBy: string;
  /** Asset details for Asset passes. */
  assets?: Asset[];
  status: GatePassStatus;
  issuedAt: Date;
  validUntil?: Date;
  returnedAt?: Date;
}
