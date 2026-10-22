import { Resource } from 'resora'

/** Full KYC submission detail for the operator review (includes the PII to verify). */
export default class AdminKycDetailResource extends Resource {
  data() {
    return {
      id: this.id,
      ownerType: this.ownerType,
      ownerId: this.ownerId,
      tier: this.tier,
      status: this.status,
      legalName: this.legalName ?? null,
      submittedAt: this.submittedAt ?? null,
      verifiedAt: this.verifiedAt ?? null,
      rejectionReason: this.rejectionReason ?? null,
      nin: this.nin ?? null,
      ninStatus: this.ninStatus ?? null,
      phone: this.phone ?? null,
      bvn: this.bvn ?? null,
      businessAddress: this.businessAddress ?? null,
      city: this.city ?? null,
      state: this.state ?? null,
      selfieUrl: this.selfieUrl ?? null,
      /** The owner's verification sessions, with links to the provider. */
      sessions: this.sessions ?? [],
      /** All of the owner's KYC records (one per profile), this one included. */
      records: this.records ?? [],
      /** The verification images, as links valid now (they expire; never stored). */
      media: this.media ?? {},
    }
  }
}
