import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-forbidden',
  imports: [RouterLink],
  template: `
    <div class="forbidden">
      <div class="icon-wrap">
        <svg viewBox="0 0 24 24" width="48" height="48" aria-hidden="true">
          <path fill="currentColor" d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-1 6h2v6h-2V7zm0 8h2v2h-2v-2z"/>
        </svg>
      </div>
      <div class="code">403</div>
      <h1>Access Restricted</h1>
      <p class="muted">
        Your current role <strong>{{ role() }}</strong> does not have permission to access this page.
      </p>
      <p class="hint muted">Contact your IT Administrator if you believe this is an error.</p>
      <a class="btn btn-primary" routerLink="/dashboard">Return to Dashboard</a>
    </div>
  `,
  styles: [
    `
      .forbidden {
        min-height: 100vh;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 10px;
        text-align: center;
        padding: 32px 24px;
        background: var(--bg-app);
      }
      .icon-wrap {
        width: 80px;
        height: 80px;
        border-radius: 50%;
        background: var(--gradient-brand-soft);
        color: var(--color-purple);
        display: grid;
        place-items: center;
        margin-bottom: 8px;
      }
      .code {
        font-size: 4rem;
        font-weight: 800;
        background: var(--gradient-brand);
        -webkit-background-clip: text;
        background-clip: text;
        color: transparent;
        line-height: 1;
      }
      h1 { font-size: 1.6rem; margin: 8px 0; }
      .hint { font-size: 0.85rem; max-width: 360px; }
      a { margin-top: 16px; }
    `,
  ],
})
export class Forbidden {
  private readonly auth = inject(AuthService);
  readonly role = computed(() => this.auth.role() ?? 'Unknown');
}
