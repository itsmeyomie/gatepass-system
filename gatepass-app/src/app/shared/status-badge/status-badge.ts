import { Component, computed, input } from '@angular/core';

/**
 * Renders a themed status pill. Maps known statuses to badge color classes.
 */
@Component({
  selector: 'app-status-badge',
  template: `<span class="badge {{ cssClass() }}">{{ status() }}</span>`,
})
export class StatusBadge {
  readonly status = input.required<string>();

  readonly cssClass = computed(() => {
    switch (this.status()) {
      case 'Pending':
        return 'badge-pending';
      case 'Approved':
        return 'badge-approved';
      case 'Rejected':
      case 'Revoked':
        return 'badge-rejected';
      case 'On Hold':
        return 'badge-pending';
      case 'Checked Out':
        return 'badge-checkedout';
      case 'Inside':
      case 'Active':
        return 'badge-inside';
      case 'Exited':
      case 'Returned':
      case 'Expired':
        return 'badge-exited';
      default:
        return 'badge-neutral';
    }
  });
}
