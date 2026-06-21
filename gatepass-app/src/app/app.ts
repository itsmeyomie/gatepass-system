import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AuthService } from './core/services/auth.service';
import { ToastContainer } from './shared/toast/toast-container';
import { Spinner } from './shared/spinner/spinner';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ToastContainer, Spinner],
  template: `
    @if (!authReady()) {
      <app-spinner [overlay]="true" label="Initializing…" />
    }
    <router-outlet />
    <app-toast-container />
  `,
})
export class App {
  private readonly auth = inject(AuthService);
  readonly authReady = this.auth.authReady;
}
