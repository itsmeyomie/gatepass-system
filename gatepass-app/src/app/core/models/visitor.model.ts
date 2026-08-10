/**
 * Visitor lifecycle status (BRD §5.2 - Visitor Approval Workflow).
 */
export enum VisitStatus {
  Pending = 'Pending',
  Approved = 'Approved',
  Rejected = 'Rejected',
  OnHold = 'On Hold',
  CheckedOut = 'Checked Out',
}

/** Department can still action the approval (approve, hold, or reject). */
export function isApprovalActionable(status: VisitStatus | string): boolean {
  return status === VisitStatus.Pending || status === VisitStatus.OnHold;
}

/** Approval is locked — no further department actions. */
export function isApprovalFinal(status: VisitStatus | string): boolean {
  return status === VisitStatus.Approved || status === VisitStatus.Rejected;
}

export enum IdType {
  NationalId = 'National ID',
  Passport = 'Passport',
}

/**
 * Visitor record (BRD §5.1 - Visitor Registration).
 */
export interface Visitor {
  id: string;
  fullName: string;
  idType: IdType;
  /** National ID or Passport number. */
  idNumber: string;
  company?: string;
  phone?: string;
  email?: string;
  /** Purpose of visit. */
  purpose: string;
  /** Department being visited. */
  department: string;
  /** Employee / person being visited. */
  personVisited: string;
  /** Data-URL or storage URL of the captured visitor photograph. */
  photoUrl?: string;
  status: VisitStatus;
  /** Vehicle plate the visitor arrived with, if any. */
  vehiclePlate?: string;
  /** How the visitor arrived — Vehicle or On foot. */
  transportMode?: 'Vehicle' | 'On foot';
  /** Vehicle make / manufacturer. */
  vehicleMake?: string;
  /** Vehicle model. */
  vehicleModel?: string;
  /** Vehicle colour. */
  vehicleColor?: string;
  /** Driver name when different from the visitor. */
  driverName?: string;
  /** Badge number printed for this visit. */
  badgeNumber?: string;
  checkInTime?: Date;
  checkOutTime?: Date;
  registeredBy: string;
  createdAt: Date;
}
