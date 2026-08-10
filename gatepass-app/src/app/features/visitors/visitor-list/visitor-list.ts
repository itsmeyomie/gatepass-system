import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { VisitorService } from '../../../core/services/visitor.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { StatusBadge } from '../../../shared/status-badge/status-badge';
import { VisitStatus } from '../../../core/models';

@Component({
  selector: 'app-visitor-list',
  imports: [DatePipe, RouterLink, StatusBadge],
  templateUrl: './visitor-list.html',
  styleUrl: './visitor-list.scss',
})
export class VisitorList {
  private readonly visitorService = inject(VisitorService);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);

  readonly statuses = ['All', VisitStatus.Pending, VisitStatus.OnHold, VisitStatus.Approved, VisitStatus.Rejected, VisitStatus.CheckedOut];
  readonly filter = signal<string>('All');
  readonly search = signal<string>('');

  readonly canRegister = computed(() => this.auth.can('visitors.register'));
  readonly canCheckOut = computed(() => this.auth.can('visitors.checkout'));

  readonly visitors = computed(() => {
    const f = this.filter();
    const q = this.search().toLowerCase().trim();
    return this.visitorService.visitors().filter((v) => {
      const matchStatus = f === 'All' || v.status === f;
      const matchSearch =
        !q ||
        v.fullName.toLowerCase().includes(q) ||
        (v.company ?? '').toLowerCase().includes(q) ||
        v.idNumber.toLowerCase().includes(q) ||
        v.department.toLowerCase().includes(q);
      return matchStatus && matchSearch;
    });
  });

  setFilter(status: string): void {
    this.filter.set(status);
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  checkOut(id: string, event: Event): void {
    event.stopPropagation();
    this.visitorService.checkOut(id);
    this.toast.success('Visitor checked out successfully.');
  }
}
