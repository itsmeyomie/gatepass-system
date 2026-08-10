import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { AppUser } from '../../../core/models';
import { Spinner } from '../../../shared/spinner/spinner';

@Component({
  selector: 'app-login',
  imports: [FormsModule, Spinner],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  email = '';
  password = '';
  rememberMe = true;
  readonly mode = signal<'signin' | 'activate'>('signin');
  readonly showPassword = signal(false);

  readonly error = signal<string | null>(null);
  readonly loading = this.auth.loading;
  readonly demoAccounts = this.auth.demoAccounts;
  readonly isDemoMode = this.auth.isDemoMode;

  setMode(next: 'signin' | 'activate'): void {
    this.mode.set(next);
    this.error.set(null);
  }

  async submit(): Promise<void> {
    this.error.set(null);
    if (!this.email.trim() || !this.password) {
      this.error.set('Please enter your email and password.');
      return;
    }

    const result =
      this.mode() === 'activate'
        ? await this.auth.activateAccount(this.email, this.password, this.rememberMe)
        : await this.auth.login(this.email, this.password, this.rememberMe);

    if (result.ok) {
      const redirect = this.route.snapshot.queryParamMap.get('redirect') ?? '/dashboard';
      await this.router.navigateByUrl(redirect);
    } else {
      this.error.set(result.error ?? 'Unable to continue.');
    }
  }

  async quickPick(user: AppUser): Promise<void> {
    this.email = user.email;
    this.password = AuthService.DEMO_PASSWORD;
    this.setMode('signin');
    await this.submit();
  }

  togglePassword(): void {
    this.showPassword.update((v) => !v);
  }
}
