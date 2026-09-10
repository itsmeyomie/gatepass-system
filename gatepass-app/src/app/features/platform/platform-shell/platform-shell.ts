import { Component, inject, signal } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-platform-shell',
  imports: [RouterOutlet],
  templateUrl: './platform-shell.html',
  styleUrl: './platform-shell.scss',
})
export class PlatformShell {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly admin = this.auth.platformAdminUser;
  readonly loggingOut = signal(false);

  async logout(): Promise<void> {
    this.loggingOut.set(true);
    await this.auth.logout();
    await this.router.navigateByUrl('/login');
    this.loggingOut.set(false);
  }
}
