# Deploying social sign-in

What has to be in place before `POST /auth/social/:provider` works on
api.itta.ng. The general release procedure (backup, build, migrate, rollback) is
in [runbook-deploy.md](runbook-deploy.md).

## 1. Provider apps

Each provider issues the ids the API checks tokens against. Create them once.

### Google (Google Cloud console → APIs & Services → Credentials)

1. Configure the OAuth consent screen (app name, support email, `email` and
   `profile` scopes) and publish it.
2. Create three OAuth client ids:
   - **Web application**: used by the web app and by Android to mint ID tokens.
     Add the web origins (`https://itta.ng`, `https://app.itta.ng`).
   - **Android**: package `com.greysoft.itta.app` and the SHA-1 of every signing
     key (debug, upload and the Play App Signing key).
   - **iOS**: bundle id of the iOS app.
3. Every one of these client ids goes into `GOOGLE_CLIENT_IDS`, since a token's
   audience is whichever client minted it.

### Apple (Apple Developer → Certificates, Identifiers & Profiles)

1. Enable **Sign in with Apple** on the app's App ID (the iOS bundle id). Native
   iOS sign-in uses this alone; it has no redirect URL.
2. For the web app, create a **Services ID** with Sign in with Apple enabled.
   Under its configuration, add every domain the web app is served from and, for
   each one, the Return URL `https://<domain>/auth/login`. The app derives this
   URL from the page it is running on, so there is nothing to set in its env,
   but Apple rejects any origin that isn't registered. For example:

   | Origin                         | Return URL                                |
   | ------------------------------ | ----------------------------------------- |
   | `https://itta.ng`              | `https://itta.ng/auth/login`              |
   | `https://app.itta.ng`          | `https://app.itta.ng/auth/login`          |
   | `https://itta.greysoft.com.ng` | `https://itta.greysoft.com.ng/auth/login` |
   | `https://itta-ng.netlify.app`  | `https://itta-ng.netlify.app/auth/login`  |

   Apple only accepts HTTPS domains, so `localhost` can't be registered. Test web
   sign-in locally through an HTTPS tunnel whose domain is on the list.
   Cloudflare Pages previews get a new `*.pages.dev` domain per deploy, so Apple
   sign-in only works on a preview whose branch domain
   (`https://<branch>.itta-b0d.pages.dev`) has been registered.

3. Apple sign-in isn't offered in the Android app: its pages are served from
   `https://localhost`, which Apple won't accept as a Return URL. App Store rules
   only require Apple next to other providers on iOS.
4. `APPLE_CLIENT_IDS` lists the bundle id and the Services ID.

### Facebook (Meta for Developers)

1. Create a **Consumer** app and add the **Facebook Login** product.
2. Add the Android platform (package name and key hashes) and the iOS platform
   (bundle id).
3. Request the `email` and `public_profile` permissions, and switch the app to
   **Live** so people outside the developer roles can sign in.
4. Copy the **App ID** and **App Secret** (Settings → Basic) into the env below.
   The **Client Token** (Settings → Advanced) is only used by the app.

## 2. API environment

Add to the server's `.env` (the deploy workflow keeps the existing file):

| Variable                 | Value                                              |
| ------------------------ | -------------------------------------------------- |
| `GOOGLE_CLIENT_IDS`      | Web, Android and iOS client ids, comma-separated   |
| `APPLE_CLIENT_IDS`       | iOS bundle id and Services ID, comma-separated     |
| `FACEBOOK_APP_ID`        | Facebook App ID                                    |
| `FACEBOOK_APP_SECRET`    | Facebook App Secret (keep it out of the app build) |
| `FACEBOOK_GRAPH_VERSION` | Optional, defaults to `v21.0`                      |

A provider with no ids answers 503 ("sign-in isn't available yet"), so they can
be enabled one at a time.

The server must reach these hosts over HTTPS:

- `www.googleapis.com` (Google signing keys)
- `appleid.apple.com` (Apple signing keys)
- `graph.facebook.com` and `limited.facebook.com` (Facebook token checks and
  Limited Login keys)

## 3. Release

1. Set the env above on the server first.
2. Merge into `main` and push it to `staging` (or `production`). The deploy
   workflow builds, runs `ark migrate --all` (creating the `social_accounts`
   table) and reloads pm2 with the current `.env`.
3. To change the ids later without a deploy, edit `.env` and run
   `pm2 startOrReload serve.config.json --env production --update-env`.

## 4. Smoke test

```sh
# 404 means the route isn't deployed; 503 means the provider has no ids yet.
curl -s -X POST https://api.itta.ng/api/auth/social/google \
  -H 'content-type: application/json' -d '{"token":"x"}'
# Expect 401: the route is live and rejected the fake token.
```

Then sign in from a real device with each provider and confirm a row lands in
`social_accounts`.

## 5. The app

The app shows a provider's button only when its ids are set in the build env
(`VITE_GOOGLE_WEB_CLIENT_ID`, `VITE_GOOGLE_IOS_CLIENT_ID`,
`VITE_FACEBOOK_APP_ID`, `VITE_FACEBOOK_CLIENT_TOKEN`, `VITE_APPLE_CLIENT_ID`).
`VITE_APPLE_CLIENT_ID` is the Services ID on web builds and the bundle id on iOS
builds. They must be the same ids listed above, or the API
rejects the tokens with 401. The native iOS and Android setup is listed in the
itta pull request that added the buttons.
