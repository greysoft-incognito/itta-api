/**
 * KYC verification mode. With `KYC_AUTO_VERIFY=false` submissions queue as
 * `pending` for an admin decision (manual / real-provider flow); otherwise the
 * built-in demo verifier resolves them inline. Default: on.
 */
export const kycAutoVerify = (): boolean => process.env.KYC_AUTO_VERIFY !== 'false'
