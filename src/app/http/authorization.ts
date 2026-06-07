import { RequestException } from '@arkstack/common'

export function assertOwner (ownerId: string | null | undefined, userId: string) {
  if (!ownerId || ownerId !== userId) {
    throw new RequestException('You are not allowed to access this resource', 403)
  }
}
