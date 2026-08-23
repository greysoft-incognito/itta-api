import { Router } from '@arkstack/driver-express'
import { resolveRuntimeDir } from '@arkstack/common'

await Router.group('/', resolveRuntimeDir('src/routes')).when((e: string) => {
  const name = e.split(/[\\/]/).pop() ?? e

  return !name.startsWith('api.') && !name.startsWith('web.')
})
