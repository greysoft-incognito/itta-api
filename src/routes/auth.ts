import { limiter } from '@arkstack/driver-express/middlewares'
import { auth } from 'src/app/http/middlewares/auth'

import AuthenticatedUserController from '@controllers/auth/AuthenticatedUserController'
import NewPasswordController from '@controllers/auth/NewPasswordController'
import RegisteredUserController from '@controllers/auth/RegisteredUserController'
import SocialAuthController from '@controllers/auth/SocialAuthController'
import { Router } from '@arkstack/driver-express'
import VerificationController from '@controllers/auth/VerificationController'

const otpLTS = parseInt(env('OTP_LIFETIME', '300'))

Router.group('/auth', () => {
  Router.post('/register', [RegisteredUserController, 'create'], [limiter(5, 60)])

  Router.post('/login', [AuthenticatedUserController, 'create'], [limiter(10, 60)])
  Router.post('/social/:provider', [SocialAuthController, 'create'], [limiter(10, 60)])
  Router.post('/login/2fa', [AuthenticatedUserController, 'store'])
  Router.post(
    '/login/2fa/resend',
    [AuthenticatedUserController, 'resend'],
    [
      limiter(
        1,
        otpLTS,
        'We have sent you a verification code. Please wait before requesting another one.',
      ),
    ],
  )
  Router.get('/me', [AuthenticatedUserController, 'show'], [auth])
  Router.get('/devices', [AuthenticatedUserController, 'index'], [auth])
  Router.delete('/logout', [AuthenticatedUserController, 'destroy'], [auth])

  Router.post(
    '/verify',
    [VerificationController, 'create'],
    [
      auth,
      limiter(
        1,
        otpLTS,
        'We have sent you a verification code. Please wait before requesting another one.',
      ),
    ],
  )
  Router.put('/verify/:object', [VerificationController, 'update'], [auth])

  Router.get('/forgot/:token', [NewPasswordController, 'show'], [limiter(10, 60)])
  Router.post(
    '/forgot',
    [NewPasswordController, 'create'],
    [
      limiter(
        1,
        otpLTS,
        'We have sent you a password reset code. Please wait before requesting another one.',
      ),
    ],
  )
  Router.put('/forgot/:token', [NewPasswordController, 'update'], [limiter(10, 60)])
})

export default () => {}
