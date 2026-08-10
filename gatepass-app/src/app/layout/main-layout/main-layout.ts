import { Component, computed, effect, ElementRef, inject, signal, viewChild, viewChildren } from '@angular/core';

import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

import { filter } from 'rxjs/operators';

import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { AuthService } from '../../core/services/auth.service';

import { navItemsForRole } from '../../core/navigation';

import { scrollRegionByKey, scrollRegionByWheel } from '../../core/utils/scroll-keyboard.util';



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

  readonly navPaneFocused = signal(false);



  private readonly navLinkRefs = viewChildren<ElementRef<HTMLAnchorElement>>('navLink');

  private readonly contentPane = viewChild<ElementRef<HTMLElement>>('contentPane');

  private readonly navPane = viewChild<ElementRef<HTMLElement>>('navPane');

  private readonly sidebarEl = viewChild<ElementRef<HTMLElement>>('sidebarEl');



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

      queueMicrotask(() => this.focusNavPaneElement());

    }

  }



  closeSidebar(): void {

    this.sidebarOpen.set(false);

  }



  onNavFocus(index: number): void {

    this.focusedNavIndex.set(index);

    this.navPaneFocused.set(false);

  }



  onNavPaneFocus(): void {

    this.navPaneFocused.set(true);

  }



  focusNavPane(event: MouseEvent): void {

    if ((event.target as HTMLElement).closest('a.nav-link')) return;

    this.focusNavPaneElement();

  }



  focusNavPaneElement(): void {

    this.navPane()?.nativeElement.focus({ preventScroll: true });

    this.navPaneFocused.set(true);

  }



  onNavKeydown(event: KeyboardEvent): void {

    const nav = event.currentTarget as HTMLElement;

    const onNavContainer = document.activeElement === nav;



    if (onNavContainer) {

      if (scrollRegionByKey(event, nav)) {

        event.preventDefault();

        return;

      }

      if (event.key === 'Enter' || event.key === ' ') {

        event.preventDefault();

        this.focusNavItem(this.focusedNavIndex(), true);

        return;

      }

    }



    const count = this.navItems().length;

    if (!count || onNavContainer) return;



    let next = this.focusedNavIndex();

    switch (event.key) {

      case 'ArrowDown':

        event.preventDefault();

        next = (next + 1) % count;

        break;

      case 'ArrowUp':

        event.preventDefault();

        next = (next - 1 + count) % count;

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



  onContentKeydown(event: KeyboardEvent): void {
    if (event.target !== this.contentPane()?.nativeElement) return;
    const pane = this.contentPane()?.nativeElement;
    if (!pane) return;
    if (scrollRegionByKey(event, pane)) {
      event.preventDefault();
    }
  }

  onLayoutWheel(event: WheelEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest('input, textarea, select, button, a, label')) {
      return;
    }

    const nav = this.navPane()?.nativeElement;
    const sidebar = this.sidebarEl()?.nativeElement;
    const content = this.contentPane()?.nativeElement;

    if (nav && sidebar?.contains(target as Node)) {
      if (scrollRegionByWheel(event, nav)) {
        event.preventDefault();
      }
      return;
    }

    if (content && scrollRegionByWheel(event, content)) {
      event.preventDefault();
    }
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

    this.navPaneFocused.set(false);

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


