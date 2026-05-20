// import type { User as AppUser } from './app/models/User'

declare module 'resora' {
  interface Config {
    stubs: {
      controller: string;
      api: string;
      model: string;
      apiResource: string;
    };
  }
}

declare module '@arkstack/auth' {
  interface User {
    id: string
    name (): any
  }
}

declare module 'clear-router/types/h3' {
  interface HttpRequest {
    rawBody?: Buffer | undefined;
  }
}

declare global {
  namespace Express {
    interface Request {
      rawBody?: Buffer | undefined;
    }
  }
}

export { }
