import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { VisitorService } from '../../../core/services/visitor.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { StatusBadge } from '../../../shared/status-badge/status-badge';
import { Approval, UserRole, VisitStatus } from '../../../core/models';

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

  readonly approvals = computed(() => {
    const user = this.auth.currentUser();
    let list = this.visitorService.approvals();

    if (user?.role === UserRole.DepartmentOfficer && user.department) {
      list = list.filter((a) => a.department === user.department);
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

  approve(a: Approval): void {
    this.visitorService.decide(a.id, VisitStatus.Approved, this.officer(), this.remarks()[a.id]);
    this.toast.success(`${a.visitorName} approved.`);
  }

  reject(a: Approval): void {
    this.visitorService.decide(a.id, VisitStatus.Rejected, this.officer(), this.remarks()[a.id]);
    this.toast.warning(`${a.visitorName} rejected.`);
  }

  private officer(): string {
    return this.auth.currentUser()?.fullName ?? 'Unknown';
  }
}
