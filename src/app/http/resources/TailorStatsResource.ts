import { Resource } from 'resora'

/**
 * TailorStatsResource
 *
 * The signed-in tailor's dashboard counts (`GET /me/tailor/stats`), built from
 * a plain object of database counts plus the profile's denormalized ratings.
 */
export default class TailorStatsResource extends Resource {
  data() {
    return {
      activeJobs: Number(this.activeJobs ?? 0),
      newRequests: Number(this.newRequests ?? 0),
      designCount: Number(this.designCount ?? 0),
      catalogCount: Number(this.catalogCount ?? 0),
      followerCount: Number(this.followerCount ?? 0),
      rating: Number(this.rating ?? 0),
      reviewCount: Number(this.reviewCount ?? 0),
      reliabilityScore: Number(this.reliabilityScore ?? 0),
    }
  }
}
