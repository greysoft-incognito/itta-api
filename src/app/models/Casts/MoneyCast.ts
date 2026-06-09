export class MoneyCast {
    static readonly max = 2_147_483_647

    static get (value: unknown): number | null | undefined {
        return MoneyCast.normalize(value)
    }

    static set (value: unknown): number | null | undefined {
        return MoneyCast.normalize(value)
    }

    private static normalize (value: unknown): number | null | undefined {
        if (value == null) {
            return value
        }

        const amount = MoneyCast.toInteger(value)

        if (amount < 0) {
            throw new RangeError('Money values cannot be negative')
        }

        if (amount > MoneyCast.max) {
            throw new RangeError(`Money values cannot exceed ${MoneyCast.max}`)
        }

        return amount
    }

    private static toInteger (value: unknown): number {
        if (typeof value === 'bigint') {
            if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
                throw new RangeError('Money values must be safe integers')
            }

            return Number(value)
        }

        if (typeof value === 'string') {
            const normalized = value.trim()

            if (!/^\d+$/.test(normalized)) {
                throw new TypeError('Money values must be whole integers')
            }

            value = Number(normalized)
        }

        if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
            throw new TypeError('Money values must be safe whole integers')
        }

        return value
    }
}
