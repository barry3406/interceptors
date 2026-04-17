// @vitest-environment node
import { vi, it, expect, beforeAll, afterEach, afterAll } from 'vitest'
import http from 'node:http'
import { HttpServer } from '@open-draft/test-server/lib/http'
import { ClientRequestInterceptor } from '../../../../src/interceptors/ClientRequest'
import { sleep } from '../../../helpers'

const httpServer = new HttpServer((app) => {
  app.get('/', async (_req, res) => {
    await new Promise((r) => setTimeout(r, 100))
    res.status(200).send('hello')
  })
})

const interceptor = new ClientRequestInterceptor()

beforeAll(async () => {
  interceptor.apply()
  await httpServer.listen()
})

afterEach(() => {
  interceptor.removeAllListeners()
})

afterAll(async () => {
  interceptor.dispose()
  await httpServer.close()
})

it('emits the "error" event exactly once when a bypassed request is destroyed while connecting', async () => {
  const errorListener = vi.fn()
  const reason = new Error('reason')

  await new Promise<void>((resolve) => {
    const request = http.request(httpServer.http.url('/'))
    request.on('error', errorListener)
    request.end()

    // Destroy the request in the next tick, before the
    // underlying socket has established its connection.
    setTimeout(() => {
      request.destroy(reason)
      resolve()
    })
  })

  // Wait for any additional error emissions to flush.
  await sleep(100)

  expect(errorListener).toHaveBeenCalledOnce()
  expect(errorListener).toHaveBeenCalledWith(reason)
})

it('emits the "error" event exactly once when a mocked request is destroyed', async () => {
  interceptor.on('request', async ({ controller }) => {
    await sleep(100)
    controller.respondWith(new Response('hello world'))
  })

  const errorListener = vi.fn()
  const reason = new Error('reason')

  await new Promise<void>((resolve) => {
    const request = http.request(httpServer.http.url('/'))
    request.on('error', errorListener)
    request.end()

    setTimeout(() => {
      request.destroy(reason)
      resolve()
    })
  })

  await sleep(100)

  expect(errorListener).toHaveBeenCalledOnce()
  expect(errorListener).toHaveBeenCalledWith(reason)
})
