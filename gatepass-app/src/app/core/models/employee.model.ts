/**
 * Employee directory entry (BRD §5.5 - Employee Directory).
 */
export interface Employee {
  id: string;
  name: string;
  department: string;
  extension: string;
  mobile: string;
  email: string;
  /** Whether this employee can approve visitor requests. */
  approvalAuthority: boolean;
  title?: string;
}
