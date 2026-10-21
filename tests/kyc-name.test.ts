import { describe, expect, it } from 'vitest'

import { formatPersonName, withoutNationality } from 'src/app/support/kyc/apply'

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

describe('withoutNationality', () => {
  it('drops the nationality code an ID prints after the given names', () => {
    expect(withoutNationality('NGOZI, AMAKA NGA', 'NGA')).toBe('NGOZI, AMAKA')
    expect(withoutNationality('Ngozi Amaka nga', 'NGA')).toBe('Ngozi Amaka')
  })

  it('keeps names that only contain the letters, or when no nationality was read', () => {
    expect(withoutNationality('NGOZI ANGA', 'NGA')).toBe('NGOZI ANGA')
    expect(withoutNationality('NGOZI, AMAKA NGA', null)).toBe('NGOZI, AMAKA NGA')
    expect(withoutNationality('NGA', 'NGA')).toBe('NGA')
  })
})
