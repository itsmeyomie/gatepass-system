import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { DEFAULT_ONBOARDING_FEE_KES, DEFAULT_PRICE_PER_USER_KES, TRIAL_DAYS } from '../../../core/models';

@Component({
  selector: 'app-signup',
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './signup.html',
  styleUrl: './signup.scss',
})
export class Signup {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  orgName = '';
  contactPhone = '';
  email = '';
  password = '';

  readonly error = signal<string | null>(null);
  readonly loading = this.auth.loading;

  readonly pricePerUser = DEFAULT_PRICE_PER_USER_KES;
  readonly onboardingFee = DEFAULT_ONBOARDING_FEE_KES;
  readonly trialDays = TRIAL_DAYS;

  async submit(): Promise<void> {
    this.error.set(null);
    if (!this.orgName.trim() || !this.email.trim() || !this.password) {
      this.error.set('Please fill in your company name, email, and password.');
      return;
    }

    const result = await this.auth.registerOrganization(this.orgName, this.email, this.password, this.contactPhone);
    if (result.ok) {
      await this.router.navigateByUrl('/dashboard');
    } else {
      this.error.set(result.error ?? 'Unable to create your organization.');
    }
  }
}
