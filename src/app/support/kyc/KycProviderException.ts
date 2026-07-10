import { RequestException } from '@arkstack/common'

type KycProviderExceptionContext = {
    provider?: string
    operation?: string
    status?: number
    code?: string
    cause?: Error
}

/**
 * A failure talking to (or configuring) a KYC provider. Carries the provider name,
 * the operation, and an optional stable `code` (e.g. `session_expired`) so callers
 * can branch without string-matching messages.
 */
export class KycProviderException extends RequestException {
    provider?: string
    operation?: string
    code?: string

    constructor (message = 'KYC provider request failed', ctx: KycProviderExceptionContext = {}) {
        // 401 from a provider is our misconfiguration, not the user's — surface 502.
        const status = ctx.status === 401 ? 502 : (ctx.status ?? 502)
        super(message, status)
        this.name = 'KycProviderException'
        this.provider = ctx.provider
        this.operation = ctx.operation
        this.code = ctx.code
    }

    static sessionExpired (provider: string, operation: string, cause?: Error) {
        return new KycProviderException('Verification session expired', {
            provider, operation, status: 409, code: 'session_expired', cause,
        })
    }

    static notRegistered (provider: string) {
        return new KycProviderException(`No KYC provider has been registered for '${provider}'`, {
            provider, status: 500,
        })
    }

    static unsupportedOperation (provider: string, operation: string) {
        return new KycProviderException(`The '${provider}' KYC provider does not support '${operation}'`, {
            provider, operation, status: 501,
        })
    }
}
