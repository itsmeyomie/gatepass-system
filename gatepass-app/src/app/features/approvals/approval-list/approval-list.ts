import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { VisitorService } from '../../../core/services/visitor.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { StatusBadge } from '../../../shared/status-badge/status-badge';
import { Approval, UserRole, VisitStatus, isApprovalActionable } from '../../../core/models';
import { departmentsMatch } from '../../../core/utils/department.util';

@Component({
  selector: 'app-approval-list',
  imports: [DatePipe, FormsModule, StatusBadge],
  templateUrl: './approval-list.html',
  styleUrl: './approval-list.scss',
})
export class ApprovalList {
  private readonly visitorService = inject(VisitorService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  readonly tabs = ['Pending', 'Processed'];
  readonly tab = signal<string>('Pending');
  readonly remarks = signal<Record<string, string>>({});

  readonly canDecide = computed(() => this.auth.can('approvals'));
  readonly statusValues = VisitStatus;

  canAction(a: Approval): boolean {
    return this.canDecide() && isApprovalActionable(a.decision);
  }

  isReleaseFromHold(a: Approval): boolean {
    return a.decision === VisitStatus.OnHold;
  }

  readonly approvals = computed(() => {
    const user = this.auth.currentUser();
    let list = this.visitorService.approvals();

    if (user?.role === UserRole.DepartmentOfficer && user.department) {
      list = list.filter((a) => departmentsMatch(a.department, user.department));
    }

    return this.tab() === 'Pending'
      ? list.filter((a) => a.decision === VisitStatus.Pending)
      : list.filter((a) => a.decision !== VisitStatus.Pending);
  });

  setTab(t: string): void {
    this.tab.set(t);
  }

  setRemark(id: string, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.remarks.update((r) => ({ ...r, [id]: value }));
  }

  canHold(a: Approval): boolean {
    return this.canAction(a) && a.decision === VisitStatus.Pending;
  }

  async approve(a: Approval): Promise<void> {
    try {
      await this.visitorService.decide(a.id, VisitStatus.Approved, this.officer(), this.remarks()[a.id]);
      this.toast.success(`${a.visitorName} approved.`);
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : 'Could not approve visitor.');
    }
  }

  async reject(a: Approval): Promise<void> {
    try {
      await this.visitorService.decide(a.id, VisitStatus.Rejected, this.officer(), this.remarks()[a.id]);
      this.toast.warning(`${a.visitorName} rejected.`);
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : 'Could not reject visitor.');
    }
  }

  async hold(a: Approval): Promise<void> {
    try {
      await this.visitorService.decide(a.id, VisitStatus.OnHold, this.officer(), this.remarks()[a.id]);
      this.toast.info(`${a.visitorName} put on hold.`);
    } catch (err) {
      this.toast.error(err instanceof Error ? err.message : 'Could not put visitor on hold.');
    }
  }

  private officer(): string {
    return this.auth.currentUser()?.fullName ?? 'Unknown';
  }
}
