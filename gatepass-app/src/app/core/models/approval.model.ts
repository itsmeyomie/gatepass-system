import { VisitStatus } from './visitor.model';

/**
 * Approval action record routed to a department (BRD §5.2).
 */
export interface Approval {
  id: string;
  visitorId: string;
  visitorName: string;
  department: string;
  personVisited: string;
  purpose: string;
  /** Resulting status of the approval decision. */
  decision: VisitStatus;
  /** Officer who actioned the request. */
  approvingOfficer?: string;
  /** Time the decision was recorded. */
  decisionTime?: Date;
  /** Optional comments / rejection reason. */
  remarks?: string;
  requestedAt: Date;
}
