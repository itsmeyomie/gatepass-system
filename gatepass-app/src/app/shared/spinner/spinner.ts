import { Component, input } from '@angular/core';

@Component({
  selector: 'app-spinner',
  template: `
    <div class="spinner-wrap" [class.overlay]="overlay()" [class.inline]="!overlay()">
      <div class="spinner" [style.width.px]="size()" [style.height.px]="size()"></div>
      @if (label()) {
        <span class="spinner-label">{{ label() }}</span>
      }
    </div>
  `,
  styles: [
    `
      .spinner-wrap {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 12px;
      }
      .spinner-wrap.overlay {
        position: fixed;
        inset: 0;
        background: rgba(245, 243, 251, 0.75);
        backdrop-filter: blur(2px);
        z-index: 9000;
      }
      .spinner {
        border: 3px solid var(--border-color);
        border-top-color: var(--color-purple);
        border-radius: 50%;
        animation: spin 0.75s linear infinite;
      }
      .spinner-label {
        font-size: 0.88rem;
        font-weight: 600;
        color: var(--text-secondary);
      }
      @keyframes spin {
        to { transform: rotate(360deg); }
      }
    `,
  ],
})
export class Spinner {
  readonly overlay = input(false);
  readonly label = input<string | null>(null);
  readonly size = input(36);
}
