import PortfolioResource from './PortfolioResource'
import { ResourceCollection } from 'resora'

export default class PortfolioCollection extends ResourceCollection {
    collects = PortfolioResource

    data () {
        return this.toObject()
    }
}
