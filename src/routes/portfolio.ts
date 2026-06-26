import PortfolioController from 'src/app/http/controllers/social/PortfolioController'
import { Router } from '@arkstack/driver-express'
import { auth } from '@arkstack/driver-express/middlewares'
import { optionalAuth } from 'src/app/http/middlewares/optionalAuth'
import { requireRole } from 'src/app/http/middlewares/requireRole'

const tailor = [auth, requireRole('tailor')]

// Public tailor portfolio.
Router.get('/tailors/:tailor/portfolio', [PortfolioController, 'index'], [optionalAuth])

// Owning tailor manages their own portfolio. `reorder` precedes the `:item` param.
Router.middleware(tailor, () => {
  Router.post('/me/portfolio', [PortfolioController, 'create'])
  Router.patch('/me/portfolio/reorder', [PortfolioController, 'reorder'])
  Router.patch('/me/portfolio/:portfolioItem', [PortfolioController, 'update'])
  Router.delete('/me/portfolio/:portfolioItem', [PortfolioController, 'destroy'])
})
