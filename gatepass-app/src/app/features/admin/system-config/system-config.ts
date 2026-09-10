import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ToastService } from '../../../core/services/toast.service';
import { environment } from '../../../../environments/environment';

interface SystemSettings {
  siteName: string;
  badgePrefix: string;
  gatePassPrefix: string;
  autoApproveKnownSuppliers: boolean;
  requireVisitorPhoto: boolean;
  ocrConfidenceThreshold: number;
  sessionTimeoutMinutes: number;
  notifyOnApproval: boolean;
}

@Component({
  selector: 'app-system-config',
  imports: [FormsModule],
  templateUrl: './system-config.html',
  styleUrl: './system-config.scss',
})
export class SystemConfig {
  private readonly toast = inject(ToastService);

  readonly isDemoMode = environment.useMockData;
  readonly saving = signal(false);

  settings: SystemSettings = {
    siteName: 'Upstack Smart Gate System',
    badgePrefix: 'VB',
    gatePassPrefix: 'GP',
    autoApproveKnownSuppliers: false,
    requireVisitorPhoto: true,
    ocrConfidenceThreshold: 60,
    sessionTimeoutMinutes: 480,
    notifyOnApproval: true,
  };

  async save(): Promise<void> {
    this.saving.set(true);
    // In production: persist to Firestore `settings/global` document
    await new Promise((r) => setTimeout(r, 600));
    this.saving.set(false);
    this.toast.success('System configuration saved.');
  }

  reset(): void {
    this.settings = {
      siteName: 'Upstack Smart Gate System',
      badgePrefix: 'VB',
      gatePassPrefix: 'GP',
      autoApproveKnownSuppliers: false,
      requireVisitorPhoto: true,
      ocrConfidenceThreshold: 60,
      sessionTimeoutMinutes: 480,
      notifyOnApproval: true,
    };
    this.toast.info('Settings reset to defaults.');
  }
}
