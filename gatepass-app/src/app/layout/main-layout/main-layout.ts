import { Component, computed, effect, ElementRef, inject, signal, viewChildren } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs/operators';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '../../core/services/auth.service';
import { navItemsForRole } from '../../core/navigation';

@Component({
  selector: 'app-main-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './main-layout.html',
  styleUrl: './main-layout.scss',
})
export class MainLayout {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly user = this.auth.currentUser;
  readonly navItems = computed(() => navItemsForRole(this.auth.role()));
  readonly sidebarOpen = signal(false);
  readonly loggingOut = signal(false);
  readonly focusedNavIndex = signal(0);

  private readonly navLinkRefs = viewChildren<ElementRef<HTMLAnchorElement>>('navLink');

  readonly initials = computed(() => {
    const name = this.user()?.fullName ?? '';
    return name
      .split(' ')
      .map((p) => p[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();
  });

  readonly roleLabel = computed(() => this.user()?.role ?? '');

  constructor() {
    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.syncFocusedNavToRoute());

    effect(() => {
      this.navItems();
      this.syncFocusedNavToRoute();
    });
  }

  toggleSidebar(): void {
    this.sidebarOpen.update((v) => !v);
    if (this.sidebarOpen()) {
      queueMicrotask(() => this.focusNavItem(this.focusedNavIndex(), false));
    }
  }

  closeSidebar(): void {
    this.sidebarOpen.set(false);
  }

  onNavFocus(index: number): void {
    this.focusedNavIndex.set(index);
  }

  onNavKeydown(event: KeyboardEvent): void {
    const count = this.navItems().length;
    if (!count) return;

    const idx = this.focusedNavIndex();
    let next = idx;

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        next = (idx + 1) % count;
        break;
      case 'ArrowUp':
        event.preventDefault();
        next = (idx - 1 + count) % count;
        break;
      case 'Home':
        event.preventDefault();
        next = 0;
        break;
      case 'End':
        event.preventDefault();
        next = count - 1;
        break;
      default:
        return;
    }

    this.focusNavItem(next);
  }

  private syncFocusedNavToRoute(): void {
    const path = this.router.url.split('?')[0];
    const items = this.navItems();
    const idx = items.findIndex(
      (item) => path === item.path || path.startsWith(`${item.path}/`),
    );
    if (idx >= 0) {
      this.focusedNavIndex.set(idx);
    }
  }

  private focusNavItem(index: number, scroll = true): void {
    this.focusedNavIndex.set(index);
    queueMicrotask(() => {
      const link = this.navLinkRefs()[index]?.nativeElement;
      if (!link) return;
      link.focus({ preventScroll: true });
      if (scroll) {
        link.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
      }
    });
  }

  async logout(): Promise<void> {
    if (this.loggingOut()) return;
    this.loggingOut.set(true);
    await this.auth.logout();
    await this.router.navigateByUrl('/login');
    this.loggingOut.set(false);
  }
}
