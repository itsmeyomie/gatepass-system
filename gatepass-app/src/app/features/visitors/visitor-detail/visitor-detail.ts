import { Component, computed, inject, input } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router } from '@angular/router';
import { VisitorService } from '../../../core/services/visitor.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { StatusBadge } from '../../../shared/status-badge/status-badge';
import { VisitStatus } from '../../../core/models';

@Component({
  selector: 'app-visitor-detail',
  imports: [DatePipe, StatusBadge],
  templateUrl: './visitor-detail.html',
  styleUrl: './visitor-detail.scss',
})
export class VisitorDetail {
  /** Bound from the route param via withComponentInputBinding(). */
  readonly id = input.required<string>();

  private readonly visitorService = inject(VisitorService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  readonly visitor = computed(() =>
    this.visitorService.visitors().find((v) => v.id === this.id()),
  );

  readonly approval = computed(() =>
    this.visitorService.approvals().find((a) => a.visitorId === this.id()),
  );

  readonly canCheckOut = computed(() => this.auth.can('visitors.checkout'));

  readonly statusValues = VisitStatus;

  back(): void {
    this.router.navigateByUrl('/visitors');
  }

  checkOut(): void {
    const v = this.visitor();
    if (v) {
      this.visitorService.checkOut(v.id);
      this.toast.success(`${v.fullName} checked out.`);
    }
  }

  printBadge(): void {
    window.print();
  }
}
