/**
 * Supplier record used for supplier visit reporting (BRD §6 - Supplier Visit Report).
 */
export interface Supplier {
  id: string;
  name: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  /** Total recorded visits, used for the Supplier Visit Report. */
  totalVisits: number;
  lastVisit?: Date;
}
