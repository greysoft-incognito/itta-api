import '@arkstack/database/setup'
import '@arkstack/http/setup'

import Application from 'src/core/app'
import { RawPhoneNumberCast } from '@kanun-hq/plugin-phone'
import { Validator } from 'kanun'
import { View } from '@arkstack/view'
import express from 'express'
import { fileValidatorPlugin } from '@kanun-hq/plugin-file'

View.boot()
Validator.use(fileValidatorPlugin)
RawPhoneNumberCast.setDefaultCountry('NG')

const expressApp = express()

export const app = new Application(expressApp)