import { Injectable, inject } from '@angular/core';
import { Firestore, collection, getDoc, getDocs } from '@angular/fire/firestore';
import { Organization, Subscription } from '../../core/models';
import { subscriptionDoc } from '../../core/utils/org-path.util';
import { firestoreDate } from '../../core/utils/firestore-mapper';

export interface OrgWithSubscription {
  org: Organization;
  subscription: Subscription | null;
}

/**
 * Platform-console reads. Deliberately a Promise.all of per-org reads rather than
 * a collectionGroup query — fine at Phase 1 scale (a handful of orgs), avoids the
 * extra index/setup a collection-group query would need.
 */
@Injectable({ providedIn: 'root' })
export class PlatformService {
  private readonly firestore = inject(Firestore, { optional: true });

  async listOrganizations(): Promise<OrgWithSubscription[]> {
    if (!this.firestore) return [];
    const orgsSnap = await getDocs(collection(this.firestore, 'organizations'));
    const orgs = orgsSnap.docs.map((d) => this.mapOrg(d.id, d.data() as Record<string, unknown>));

    const withSubs = await Promise.all(
      orgs.map(async (org) => {
        const subSnap = await getDoc(subscriptionDoc(this.firestore!, org.id));
        return {
          org,
          subscription: subSnap.exists() ? this.mapSubscription(subSnap.data() as Record<string, unknown>) : null,
        };
      }),
    );
    return withSubs.sort((a, b) => b.org.createdAt.getTime() - a.org.createdAt.getTime());
  }

  private mapOrg(id: string, data: Record<string, unknown>): Organization {
    return {
      id,
      name: (data['name'] as string) ?? '',
      slug: (data['slug'] as string) ?? id,
      contactEmail: (data['contactEmail'] as string) ?? '',
      contactPhone: (data['contactPhone'] as string) || undefined,
      status: (data['status'] as Organization['status']) ?? 'active',
      createdAt: firestoreDate(data['createdAt']),
      createdBy: (data['createdBy'] as string) ?? '',
    };
  }

  private mapSubscription(data: Record<string, unknown>): Subscription {
    return {
      orgId: (data['orgId'] as string) ?? '',
      orgName: (data['orgName'] as string) ?? '',
      status: (data['status'] as Subscription['status']) ?? 'trialing',
      planCode: 'standard-per-user',
      pricePerUserKes: (data['pricePerUserKes'] as number) ?? 1000,
      onboardingFeeKes: (data['onboardingFeeKes'] as number) ?? 80000,
      onboardingFeePaid: data['onboardingFeePaid'] === true,
      trialStartedAt: firestoreDate(data['trialStartedAt']),
      trialEndsAt: firestoreDate(data['trialEndsAt']),
      currentPeriodStart: data['currentPeriodStart'] ? firestoreDate(data['currentPeriodStart']) : null,
      currentPeriodEnd: data['currentPeriodEnd'] ? firestoreDate(data['currentPeriodEnd']) : null,
      graceEndsAt: data['graceEndsAt'] ? firestoreDate(data['graceEndsAt']) : null,
      lastPaymentAt: data['lastPaymentAt'] ? firestoreDate(data['lastPaymentAt']) : null,
      activeUserCountAtLastInvoice: (data['activeUserCountAtLastInvoice'] as number) ?? null,
      updatedAt: firestoreDate(data['updatedAt']),
    };
  }
}
