import '@arkstack/database/setup'
import '@arkstack/http/setup'
import '@arkstack/jobs/setup'
// Mirrors the plugins the setup imports register on `CoreRouter` onto the
// Express router that serves requests. Invoked from `Application.boot()` — NOT
// at import time, because the resolvers only land on a later tick.
import './route-binding'
// Registers dispatchable jobs so a queue worker can reconstruct them by name.
import '@app/jobs'

import * as express from 'express'

import Application from '../core/app'
import { RawPhoneNumberCast } from '@kanun-hq/plugin-phone'
import { Validator } from 'kanun'
import { View } from '@arkstack/view'
import { fileValidatorPlugin } from '@kanun-hq/plugin-file'
import { interopDefault } from '@arkstack/common'
import { registerKycWebhookSync } from 'src/app/support/kyc'

View.boot()
Validator.use(fileValidatorPlugin)
RawPhoneNumberCast.setDefaultCountry('NG')
registerKycWebhookSync()

const expressApp = interopDefault(express)()

export const app = new Application(expressApp)
