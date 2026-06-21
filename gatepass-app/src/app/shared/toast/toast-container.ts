import { Component, inject } from '@angular/core';
import { ToastService, ToastType } from '../../core/services/toast.service';

@Component({
  selector: 'app-toast-container',
  template: `
    <div class="toast-stack" aria-live="polite" aria-atomic="true">
      @for (toast of toasts(); track toast.id) {
        <div class="toast toast-{{ toast.type }}" role="alert">
          <span class="toast-icon">{{ icon(toast.type) }}</span>
          <span class="toast-msg">{{ toast.message }}</span>
          <button class="toast-close" (click)="dismiss(toast.id)" aria-label="Dismiss">×</button>
        </div>
      }
    </div>
  `,
  styles: [
    `
      .toast-stack {
        position: fixed;
        top: 20px;
        right: 20px;
        z-index: 9999;
        display: flex;
        flex-direction: column;
        gap: 10px;
        max-width: min(420px, calc(100vw - 40px));
        pointer-events: none;
      }
      .toast {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 14px 16px;
        border-radius: var(--radius-md);
        background: var(--bg-surface);
        border: 1px solid var(--border-color);
        box-shadow: var(--shadow-lg);
        pointer-events: auto;
        animation: slideIn 0.28s ease;
      }
      @keyframes slideIn {
        from { opacity: 0; transform: translateX(24px); }
        to { opacity: 1; transform: translateX(0); }
      }
      .toast-success { border-left: 4px solid var(--status-approved); }
      .toast-error { border-left: 4px solid var(--status-rejected); }
      .toast-warning { border-left: 4px solid var(--status-pending); }
      .toast-info { border-left: 4px solid var(--color-purple); }
      .toast-icon { font-size: 1.1rem; flex-shrink: 0; }
      .toast-msg { flex: 1; font-size: 0.88rem; font-weight: 500; line-height: 1.4; }
      .toast-close {
        border: none;
        background: transparent;
        font-size: 1.3rem;
        line-height: 1;
        color: var(--text-secondary);
        cursor: pointer;
        padding: 0 2px;
        transition: color 0.12s ease;
      }
      .toast-close:hover { color: var(--text-primary); }
    `,
  ],
})
export class ToastContainer {
  private readonly toastService = inject(ToastService);
  readonly toasts = this.toastService.toasts;

  dismiss(id: string): void {
    this.toastService.dismiss(id);
  }

  icon(type: ToastType): string {
    switch (type) {
      case 'success':
        return '✓';
      case 'error':
        return '✕';
      case 'warning':
        return '⚠';
      default:
        return 'ℹ';
    }
  }
}
