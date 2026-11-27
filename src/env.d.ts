import type { MeasurementGrant } from '@app/models/MeasurementGrant'
import type { PartnerClient } from '@app/models/PartnerClient'

declare global {
  namespace Express {
    interface Request {
      adminPermission?: string | undefined
      partnerClient?: PartnerClient | undefined
      measurementGrant?: MeasurementGrant | undefined
    }
  }
}

declare module 'express' {
  interface Request {
    adminPermission?: string | undefined
    partnerClient?: PartnerClient | undefined
    measurementGrant?: MeasurementGrant | undefined
  }
}

export {}
