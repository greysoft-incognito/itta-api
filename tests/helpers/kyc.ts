import { ClientProfile } from 'src/app/models/ClientProfile'
import { SellerProfile } from 'src/app/models/SellerProfile'
import { TailorProfile } from 'src/app/models/TailorProfile'

/**
 * Give every profile a user has a verified KYC record at `tier` (default 2: identity
 * and address), for tests whose subject isn't verification but whose actions need it
 * (bidding, listing, high-value requests, payouts). Call it after creating the
 * profiles.
 */
export async function verifyKyc(userId: string, tier: 1 | 2 = 2): Promise<void> {
  for (const model of [ClientProfile, TailorProfile, SellerProfile]) {
    for (const profile of (await model.query().where({ userId }).get()).all()) {
      const kyc = (await profile.kyc().first()) ?? profile.kyc().make()
      // A verified record was submitted too; leaving submittedAt empty would sort
      // it ahead of real submissions in the admin queue (nulls first, descending).
      const now = new Date().toISOString()

      await kyc
        .fill({
          tier,
          status: 'verified',
          ninStatus: 'verified',
          submittedAt: now,
          verifiedAt: now,
        } as never)
        .save()
    }
  }
}
