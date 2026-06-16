import PortfolioController from 'src/app/http/controllers/social/PortfolioController'
import { Router } from '@arkstack/driver-express'
import { auth } from '@arkstack/driver-express/middlewares'
import { optionalAuth } from 'src/app/http/middlewares/optionalAuth'
import { requireRole } from 'src/app/http/middlewares/requireRole'

const creator = [auth, requireRole('creator')]

// Public creator portfolio.
Router.get('/creators/:creator/portfolio', [PortfolioController, 'index'], [optionalAuth])

// Owning creator manages their own portfolio. `reorder` precedes the `:item` param.
Router.middleware(creator, () => {
  Router.post('/me/portfolio', [PortfolioController, 'create'])
  Router.patch('/me/portfolio/reorder', [PortfolioController, 'reorder'])
  Router.patch('/me/portfolio/:portfolioItem', [PortfolioController, 'update'])
  Router.delete('/me/portfolio/:portfolioItem', [PortfolioController, 'destroy'])
})
