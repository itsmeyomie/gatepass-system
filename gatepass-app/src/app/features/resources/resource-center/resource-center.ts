import { Component, inject, signal } from '@angular/core';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-resource-center',
  templateUrl: './resource-center.html',
  styleUrl: './resource-center.scss',
})
export class ResourceCenter {
  readonly isDemoMode = inject(AuthService).isDemoMode;
  readonly apkUrl = '/downloads/dessra-gatepass-android.apk';
  readonly apkFileName = 'dessra-gatepass-android.apk';
  readonly apkVersion = '1.0.0 debug';
  readonly apkFileSize = '65.1 MB';

  readonly installOpen = signal(false);

  toggleInstall(): void {
    this.installOpen.update((open) => !open);
  }
}
