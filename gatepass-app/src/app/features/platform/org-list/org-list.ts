import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { PlatformService, OrgWithSubscription } from '../platform.service';
import { accessState } from '../../../core/utils/subscription-state.util';

@Component({
  selector: 'app-org-list',
  imports: [CommonModule],
  templateUrl: './org-list.html',
  styleUrl: './org-list.scss',
})
export class OrgList implements OnInit {
  private readonly platform = inject(PlatformService);

  readonly rows = signal<OrgWithSubscription[]>([]);
  readonly loading = signal(true);

  async ngOnInit(): Promise<void> {
    this.rows.set(await this.platform.listOrganizations());
    this.loading.set(false);
  }

  state(row: OrgWithSubscription): string {
    return accessState(row.subscription);
  }
}
