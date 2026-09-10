export type OrganizationStatus = 'active' | 'suspended';

/** A paying tenant company. Doc id == orgId (URL-safe slug). */
export interface Organization {
  id: string;
  name: string;
  slug: string;
  contactEmail: string;
  contactPhone?: string;
  status: OrganizationStatus;
  createdAt: Date;
  createdBy: string;
}
