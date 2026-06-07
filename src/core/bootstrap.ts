import '@arkstack/database/setup'
import '@arkstack/http/setup'
import '@arkstack/database/setup'
import '@arkstack/http/setup'

import * as express from 'express'

import Application from '../core/app'
import { RawPhoneNumberCast } from '@kanun-hq/plugin-phone'
import { Validator } from 'kanun'
import { View } from '@arkstack/view'
import { fileValidatorPlugin } from '@kanun-hq/plugin-file'
import { interopDefault } from '@arkstack/common'

View.boot()
Validator.use(fileValidatorPlugin)
RawPhoneNumberCast.setDefaultCountry('NG')

const expressApp = interopDefault(express)()

export const app = new Application(expressApp)
