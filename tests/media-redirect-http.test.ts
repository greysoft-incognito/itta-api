import { app } from 'src/core/bootstrap'

import { afterEach, describe, expect, it, vi } from 'vitest'

import { Media } from 'src/app/models/Media'
import { Storage } from '@arkstack/filesystem'
import apiRequest from 'parasito'
import { randomUUID } from 'node:crypto'

void app

const created: Media[] = []

async function makeMedia(): Promise<Media> {
  const objectKey = `uploads/redirect-test/${randomUUID()}.webp`

  await Storage.disk('public').put(objectKey, Buffer.from('x'))

  const media = await new Media()
    .fill({
      ownerId: null,
      disk: 'public',
      objectKey,
      url: `http://localhost:3000/${objectKey}`,
      mimeType: 'image/webp',
      byteSize: 1,
      checksum: randomUUID(),
      purpose: 'attachment',
      status: 'pending',
      variants: {},
    })
    .save()

  created.push(media)

  return media
}

describe('permanent media links', () => {
  afterEach(async () => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()

    for (const media of created) await media.delete()
    created.length = 0
  })

  it('hands out our own /api/media link on remote disks, never a signed bucket URL', async () => {
    const media = await makeMedia()

    // `config` is a runtime global installed at boot; pin APP_URL for the assertion.
    vi.stubGlobal('config', () => 'https://api.example.test/')
    vi.spyOn(Storage, 'disk').mockReturnValue({
      getDriverName: () => 's3',
    } as unknown as ReturnType<typeof Storage.disk>)

    expect(await media.resolveUrl()).toBe(`https://api.example.test/api/media/${media.id}`)
  })

  it('redirects /api/media/:id to a freshly signed URL', async () => {
    const media = await makeMedia()
    // A remote disk whose signer counts calls. The test client (superagent)
    // always follows redirects, so the "signed" URL points back at this app
    // and we check the hop it took.
    const getSignedUrl = vi.fn(async () => '/api/health')

    vi.spyOn(Storage, 'disk').mockReturnValue({
      getDriverName: () => 's3',
      getSignedUrl,
    } as unknown as ReturnType<typeof Storage.disk>)

    const res = await apiRequest(app).get(`/api/media/${media.id}`)
    const hops = (res.raw as { redirects?: string[] }).redirects ?? []

    expect(getSignedUrl).toHaveBeenCalledWith(media.objectKey)
    expect(hops).toHaveLength(1)
    expect(hops[0]).toMatch(/\/api\/health$/)
  })

  it('404s an unknown media id', async () => {
    const res = await apiRequest(app).get(`/api/media/${randomUUID()}`)

    expect(res.status).toBe(404)
  })
})
