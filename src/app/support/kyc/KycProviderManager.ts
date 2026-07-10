import { KycProvider } from './KycProvider'
import { kycConfig } from './config'
import { KycProviderException } from './KycProviderException'
import type { KycProviderName } from './types'

type KycProviderFactory = () => KycProvider

/**
 * Registry of KYC providers. The active one is chosen by config (`KYC_PROVIDER`),
 * so switching vendors is a config change, never a code change at the call sites.
 */
export class KycProviderManager {
    private static providers = new Map<string, KycProviderFactory>()

    static defaultProvider (): KycProviderName {
        return kycConfig<KycProviderName>('kyc.provider') ?? 'local'
    }

    static register (provider: KycProviderName, factory: KycProviderFactory) {
        this.providers.set(provider, factory)

        return this
    }

    static has (provider: KycProviderName) {
        return this.providers.has(provider)
    }

    static registeredProviders () {
        return Array.from(this.providers.keys())
    }

    static resolve (provider?: KycProviderName) {
        const name = provider ?? this.defaultProvider()
        const factory = this.providers.get(name)
        if (!factory) throw KycProviderException.notRegistered(name)

        return factory()
    }

    static reset () {
        this.providers.clear()
    }
}
