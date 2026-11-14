/** Comma-separated env value as a trimmed list. */
const list = (value: unknown): string[] =>
  String(value ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)

export default () => {
  return {
    google: {
      // Every OAuth client that mints ID tokens for the app: web, Android and iOS.
      client_ids: list(env('GOOGLE_CLIENT_IDS')),
    },
    apple: {
      // The iOS bundle id, plus the Services ID used by web and Android sign-in.
      client_ids: list(env('APPLE_CLIENT_IDS')),
    },
    facebook: {
      app_id: env('FACEBOOK_APP_ID'),
      app_secret: env('FACEBOOK_APP_SECRET'),
      graph_version: env('FACEBOOK_GRAPH_VERSION', 'v21.0'),
    },
  }
}
