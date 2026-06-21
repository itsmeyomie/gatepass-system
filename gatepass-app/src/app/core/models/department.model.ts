/**
 * Organizational department (BRD §5.2 — approval routing).
 */
export interface Department {
  id: string;
  name: string;
  /** Short code for badges and reports (e.g. PROC, FIN). */
  code: string;
  active: boolean;
  createdAt: Date;
}
