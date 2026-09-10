import { Injectable, DestroyRef, effect, inject, signal } from '@angular/core';
import { Firestore, onSnapshot, orderBy, query, updateDoc } from '@angular/fire/firestore';
import { PlateCapture, PlateCaptureStatus } from '../models/plate-capture.model';
import { environment } from '../../../environments/environment';
import { ToastService } from './toast.service';
import { OrgContextService } from './org-context.service';
import { orgCollection, orgDoc } from '../utils/org-path.util';

const DEMO_STORAGE_KEY = 'dessra_plate_captures';
const DEMO_CHANNEL = 'dessra_plate_captures_channel';

function mapDoc(id: string, data: Record<string, unknown>): PlateCapture {
  const capturedAt = data['capturedAt'];
  return {
    id,
    imageUrl: (data['imageUrl'] as string) ?? '',
    storagePath: (data['storagePath'] as string) ?? '',
    plateNumber: (data['plateNumber'] as string | null) ?? null,
    capturedBy: (data['capturedBy'] as string) ?? '',
    capturedByName: (data['capturedByName'] as string) ?? 'Unknown',
    capturedAt:
      capturedAt && typeof capturedAt === 'object' && 'toDate' in capturedAt
        ? (capturedAt as { toDate: () => Date }).toDate()
        : capturedAt
          ? new Date(capturedAt as string | number)
          : new Date(),
    status: (data['status'] as PlateCaptureStatus) ?? 'pending',
    deviceInfo: data['deviceInfo'] as string | undefined,
    ocrConfidence: data['ocrConfidence'] as number | undefined,
  };
}

/**
 * Real-time plate capture feed from the Android field app.
 *
 * Production: Firestore `plateCaptures` collection with onSnapshot listener.
 * Demo mode: localStorage + BroadcastChannel for same-browser testing.
 */
@Injectable({ providedIn: 'root' })
export class PlateCaptureService {
  private readonly firestore = inject(Firestore, { optional: true });
  private readonly toast = inject(ToastService);
  private readonly orgContext = inject(OrgContextService);
  private readonly destroyRef = inject(DestroyRef);

  readonly captures = signal<PlateCapture[]>([]);
  readonly loading = signal(true);

  private unsubscribe: (() => void) | null = null;
  private knownIds = new Set<string>();
  private channel: BroadcastChannel | null = null;
  private currentOrgId: string | null = null;

  constructor() {
    if (this.useTestRelay() || this.useDemoMode()) {
      this.startListening();
    } else {
      effect(() => {
        const orgId = this.orgContext.orgId();
        this.currentOrgId = orgId;
        this.stopFirestoreListener();
        if (orgId) {
          this.startFirestoreListener(orgId);
        } else {
          this.loading.set(false);
        }
      });
    }
    this.destroyRef.onDestroy(() => this.stopListening());
  }

  /** Update capture status after web-side OCR / vehicle match. */
  async updateStatus(id: string, status: PlateCaptureStatus, plateNumber?: string): Promise<void> {
    if (this.useTestRelay()) {
      const baseUrl = environment.testRelayUrl.replace(/\/$/, '');
      const payload: Record<string, unknown> = { status };
      if (plateNumber !== undefined) payload['plateNumber'] = plateNumber;
      await fetch(`${baseUrl}/api/plate-captures/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      return;
    }
    if (this.useDemoMode()) {
      const patch: Partial<PlateCapture> = { status };
      if (plateNumber !== undefined) patch.plateNumber = plateNumber;
      this.patchDemoCapture(id, patch);
      return;
    }

    if (!this.firestore || !this.currentOrgId) return;
    const payload: Record<string, unknown> = { status };
    if (plateNumber !== undefined) payload['plateNumber'] = plateNumber;
    await updateDoc(orgDoc(this.firestore, this.currentOrgId, 'plateCaptures', id), payload);
  }

  /** Demo helper: simulate an Android upload from the web UI. */
  addDemoCapture(capture: Omit<PlateCapture, 'id'>): PlateCapture {
    const record: PlateCapture = {
      ...capture,
      id: `pc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    };
    const list = [record, ...this.readDemoCaptures()];
    this.writeDemoCaptures(list);
    this.captures.set(list);
    this.notifyDemoChannel();
    this.toastOnNew(record);
    return record;
  }

  private useDemoMode(): boolean {
    return (
      !environment.testMode &&
      (environment.useMockData ||
        !this.firestore ||
        environment.firebase.apiKey === 'YOUR_API_KEY')
    );
  }

  private useTestRelay(): boolean {
    return environment.testMode && !!environment.testRelayUrl;
  }

  private startListening(): void {
    if (this.useTestRelay()) {
      this.startTestRelayListener();
      return;
    }
    this.startDemoListener();
  }

  private startTestRelayListener(): void {
    this.loading.set(true);
    const baseUrl = environment.testRelayUrl.replace(/\/$/, '');

    const loadCaptures = async (): Promise<void> => {
      try {
        const response = await fetch(`${baseUrl}/api/plate-captures`);
        if (!response.ok) throw new Error('Relay fetch failed');
        const data = (await response.json()) as { captures: PlateCapture[] };
        const list = data.captures.map((capture) => ({
          ...capture,
          capturedAt: new Date(capture.capturedAt),
        }));

        if (!this.loading()) {
          for (const capture of list) {
            if (!this.knownIds.has(capture.id)) {
              this.knownIds.add(capture.id);
              this.toastOnNew(capture);
            }
          }
        } else {
          list.forEach((capture) => this.knownIds.add(capture.id));
        }

        this.captures.set(list);
        this.loading.set(false);
      } catch {
        this.loading.set(false);
        this.toast.error('E2E test relay unavailable. Start test-relay/server.mjs');
      }
    };

    void loadCaptures();

    if (typeof EventSource !== 'undefined') {
      const source = new EventSource(`${baseUrl}/api/plate-captures/stream`);
      source.addEventListener('capture', () => void loadCaptures());
      source.addEventListener('update', () => void loadCaptures());
      source.onerror = () => {
        source.close();
      };
      this.destroyRef.onDestroy(() => source.close());
    } else {
      const intervalId = window.setInterval(() => void loadCaptures(), 3000);
      this.destroyRef.onDestroy(() => window.clearInterval(intervalId));
    }
  }

  private startDemoListener(): void {
    this.loading.set(true);
    const list = this.readDemoCaptures();
    this.captures.set(list);
    list.forEach((c) => this.knownIds.add(c.id));
    this.loading.set(false);

    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(DEMO_CHANNEL);
      this.channel.onmessage = () => this.refreshDemoCaptures(true);
    }

    window.addEventListener('storage', this.onStorageEvent);
  }

  private readonly onStorageEvent = (event: StorageEvent): void => {
    if (event.key === DEMO_STORAGE_KEY) {
      this.refreshDemoCaptures(true);
    }
  };

  private refreshDemoCaptures(notifyNew: boolean): void {
    const list = this.readDemoCaptures();
    if (notifyNew) {
      for (const capture of list) {
        if (!this.knownIds.has(capture.id)) {
          this.knownIds.add(capture.id);
          this.toastOnNew(capture);
        }
      }
    }
    this.captures.set(list);
  }

  private startFirestoreListener(orgId: string): void {
    if (!this.firestore) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.knownIds.clear();

    const q = query(orgCollection(this.firestore, orgId, 'plateCaptures'), orderBy('capturedAt', 'desc'));

    this.unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: PlateCapture[] = [];
        snapshot.forEach((docSnap) => {
          list.push(mapDoc(docSnap.id, docSnap.data() as Record<string, unknown>));
        });

        if (!this.loading()) {
          for (const capture of list) {
            if (!this.knownIds.has(capture.id)) {
              this.knownIds.add(capture.id);
              this.toastOnNew(capture);
            }
          }
        } else {
          list.forEach((c) => this.knownIds.add(c.id));
        }

        this.captures.set(list);
        this.loading.set(false);
      },
      () => {
        this.loading.set(false);
        this.toast.error('Unable to load live plate captures.');
      },
    );
  }

  private toastOnNew(capture: PlateCapture): void {
    const plate = capture.plateNumber ? ` — ${capture.plateNumber}` : '';
    this.toast.info(`New plate capture from ${capture.capturedByName}${plate}`);
  }

  private readDemoCaptures(): PlateCapture[] {
    try {
      const raw = localStorage.getItem(DEMO_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as PlateCapture[];
      return parsed
        .map((c) => ({ ...c, capturedAt: new Date(c.capturedAt) }))
        .sort((a, b) => b.capturedAt.getTime() - a.capturedAt.getTime());
    } catch {
      return [];
    }
  }

  private writeDemoCaptures(list: PlateCapture[]): void {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(list));
  }

  private patchDemoCapture(id: string, patch: Partial<PlateCapture>): void {
    const list = this.readDemoCaptures().map((c) => (c.id === id ? { ...c, ...patch } : c));
    this.writeDemoCaptures(list);
    this.captures.set(list);
    this.notifyDemoChannel();
  }

  private notifyDemoChannel(): void {
    this.channel?.postMessage('updated');
  }

  private stopFirestoreListener(): void {
    this.unsubscribe?.();
    this.unsubscribe = null;
  }

  private stopListening(): void {
    this.stopFirestoreListener();
    this.channel?.close();
    window.removeEventListener('storage', this.onStorageEvent);
  }
}
