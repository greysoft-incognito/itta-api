import { describe, expect, it } from 'vitest'

import { formatPersonName } from 'src/app/support/kyc/apply'

describe('formatPersonName', () => {
  it('drops the commas an ID prints between names and title-cases capitals', () => {
    expect(formatPersonName('NGOZI, AMAKA EZE')).toBe('Ngozi Amaka Eze')
    expect(formatPersonName('  EZE ,  NGOZI  ')).toBe('Eze Ngozi')
  })

  it('keeps hyphenated and apostrophe parts capitalised', () => {
    expect(formatPersonName("ADA-OBI O'NEIL")).toBe("Ada-Obi O'Neil")
  })

  it('keeps a mixed-case name as printed', () => {
    expect(formatPersonName('Ada McDonald, de la Cruz')).toBe('Ada McDonald de la Cruz')
  })

  it('returns null for an empty read', () => {
    expect(formatPersonName('')).toBeNull()
    expect(formatPersonName(' , ')).toBeNull()
    expect(formatPersonName(null)).toBeNull()
  })
})
