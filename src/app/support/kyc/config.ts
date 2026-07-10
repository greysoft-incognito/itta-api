/**
 * Loosely-typed accessor for the `kyc` config tree. The global `config()` is typed
 * against a build-generated registry that only refreshes on `ark build`, so reading
 * freshly-added `kyc.*` dot-paths through it fails typecheck until the next build.
 * This wrapper localizes that gap to one place instead of casting at every call.
 *
 * It reads the `config` global lazily (at call time), so importing the KYC subsystem
 * during model registration — before bootstrap installs the global — is safe.
 */
export function kycConfig<T = unknown> (key: string, fallback?: T): T {
    return (config as unknown as (k: string, f?: T) => T)(key, fallback)
}
