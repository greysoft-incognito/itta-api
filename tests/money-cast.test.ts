import { describe, expect, it } from 'vitest'

import { Bid } from 'src/app/models/Bid'
import { CreatorProfile } from 'src/app/models/CreatorProfile'
import { Job } from 'src/app/models/Job'
import { MoneyCast } from 'src/app/models/Casts/MoneyCast'
import { Design } from 'src/app/models/Design'
import { Fabric } from 'src/app/models/Fabric'
import { SewRequest } from 'src/app/models/SewRequest'

describe('MoneyCast', () => {
    it.each([
        [0, 0],
        [25_000, 25_000],
        ['25000', 25_000],
        [' 25000 ', 25_000],
        [25_000n, 25_000],
        [null, null],
        [undefined, undefined],
    ])('normalizes %s to an integer money value', (value, expected) => {
        expect(MoneyCast.set(value)).toBe(expected)
        expect(MoneyCast.get(value)).toBe(expected)
    })

    it.each([
        -1,
        '-1',
        10.5,
        '10.5',
        '',
        'one hundred',
        Number.NaN,
        Number.POSITIVE_INFINITY,
        Number.MAX_SAFE_INTEGER + 1,
        MoneyCast.max + 1,
        BigInt(Number.MAX_SAFE_INTEGER) + 1n,
        {},
    ])('rejects invalid money value %s', (value) => {
        expect(() => MoneyCast.set(value)).toThrow()
        expect(() => MoneyCast.get(value)).toThrow()
    })

    it('is applied to every current monetary model attribute', () => {
        const design = new Design().setAttribute('price', '50000')
        const fabric = new Fabric().setAttribute('pricePerUnit', '4500')
        const bid = new Bid().setAttribute('amount', '25000')
        const sewRequest = new SewRequest().setAttribute('budgetAmount', '20000')
        const job = new Job().setAttribute('price', '90000')
        const creatorProfile = new CreatorProfile().setAttribute('startingPrice', '15000')

        expect(design.getAttribute('price')).toBe(50_000)
        expect(fabric.getAttribute('pricePerUnit')).toBe(4_500)
        expect(bid.getAttribute('amount')).toBe(25_000)
        expect(sewRequest.getAttribute('budgetAmount')).toBe(20_000)
        expect(job.getAttribute('price')).toBe(90_000)
        expect(creatorProfile.getAttribute('startingPrice')).toBe(15_000)
    })
})
