import { Router } from '@arkstack/driver-express'
import path from 'path'
import { ExpressDriver } from '@arkstack/driver-express'
import { Arkstack, ArkstackRouterContract, ArkstackRouteListOptions } from '@arkstack/contract'
import { type Express, type Handler } from 'express'
import middlewareConfig from 'src/config/middleware'
import { invalidIdToNotFound } from './invalid-id'
import { mirrorRouteBinding } from './route-binding'

export default class Application extends Arkstack<Express, unknown, Handler> {
  /**
   * Creates an instance of the Application class, initializing
   * the Express driver with the provided options and creating an Express
   * application instance.
   *
   * @param app
   */
  constructor(app?: Express) {
    super()
    this.driver = new ExpressDriver({
      bindRouter: async (runtime) => {
        runtime.use(await Router.bind())
      },
    })

    this.app = app ?? this.driver.createApp()

    // Behind a reverse proxy (nginx in staging/prod), trust it so `req.ip`
    // reflects the real client from `X-Forwarded-For`. Without this,
    // express-rate-limit throws ERR_ERL_UNEXPECTED_X_FORWARDED_FOR on
    // rate-limited routes (e.g. /auth/register), which surfaced as an nginx 502.
    // `1` = trust one proxy hop (nginx); bump via TRUST_PROXY for extra hops.
    this.app.set('trust proxy', Number(process.env.TRUST_PROXY ?? 1) || 1)

    Application.app = this.app
    globalThis.app = () => this.app as never
  }

  /**
   * Gets the ArkstackRouterContract implementation for the Express framework.
   *
   * @returns
   */
  getRouter(): ArkstackRouterContract<Express, unknown> {
    return {
      bind: (_app: Express) => Router.bind(),
      list: (options: ArkstackRouteListOptions = {}) => Router.list(options),
    }
  }

  /**
   * Boots the application by mounting public assets, binding the
   * router, applying middleware, and starting the server.
   *
   * @param port    The numeric port to run the server on
   * @param defer   Set to true to skip server startup
   */
  public async boot(port: number, defer = false) {
    // Load public assets
    await this.driver.mountPublicAssets(this.app, path.join(Arkstack.rootDir(), 'public'))

    // Apply all middleware
    await this.driver.applyMiddleware(this.app, middlewareConfig(this.app) as any)

    // Restore @Bind() model binding on the router that actually serves
    // requests. Must run here: the resolvers register asynchronously after the
    // setup imports, so doing it at module load copies an empty set.
    mirrorRouteBinding()

    // Bind the router
    await this.driver.bindRouter(this.app)

    // §8.ac: a non-uuid id is a 404, not a 500. This has to sit between the
    // router and the framework's handler — `after` middleware is applied
    // before the routes are bound, so an error handler there never fires.
    this.app.use(invalidIdToNotFound)

    // Error Handler
    await this.driver.registerErrorHandler?.(this.app)

    // Start the server
    if (defer !== true) {
      await this.driver.start(this.app, port)
    }
  }
}
