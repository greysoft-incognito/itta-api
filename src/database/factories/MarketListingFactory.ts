import { MarketListing } from 'src/app/models/MarketListing'
import { ModelFactory } from '@arkstack/database'

export class MarketListingFactory extends ModelFactory<MarketListing> {
    protected model = MarketListing

    protected definition (_sequence: number) {
        return {
            kind: 'ready-made',
        } as never
    }
}
