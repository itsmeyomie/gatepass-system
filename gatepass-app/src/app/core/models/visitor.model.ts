/**
 * Visitor lifecycle status (BRD §5.2 - Visitor Approval Workflow).
 */
export enum VisitStatus {
  Pending = 'Pending',
  Approved = 'Approved',
  Rejected = 'Rejected',
  CheckedOut = 'Checked Out',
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
  /** Badge number printed for this visit. */
  badgeNumber?: string;
  checkInTime?: Date;
  checkOutTime?: Date;
  registeredBy: string;
  createdAt: Date;
}
