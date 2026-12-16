import { useMemo } from 'react'
import DealCard from './DealCard'
import {
  selectTopDeals,
  useDeals,
} from '../lib/dealsData'

export default function TopDeals({ getGameActions, onNavigate, onOpenGameDetail }) {
  const { deals, loading, error, reload } = useDeals()
  const topDeals = useMemo(() => selectTopDeals(deals, 10), [deals])

  return (
    <section className="top-deals" aria-labelledby="top-deals-heading">
      <header className="lr-section-heading">
        <div className="lr-section-heading__copy">
          <span className="lr-section-heading__kicker">INDIA PC SAVINGS</span>
          <h2 id="top-deals-heading">
            Top <strong>Deals</strong>
          </h2>
        </div>
        <button
          type="button"
          className="lr-button lr-button--ghost"
          onClick={() => onNavigate('deals')}
        >
          View All
        </button>
      </header>

      <div className="top-deals__row" aria-busy={loading}>
        {loading &&
          Array.from({ length: 10 }, (_, index) => (
            <DealCard key={`topdeal-skel-${index}`} loading />
          ))}

        {!loading &&
          topDeals.map((deal) => (
            <DealCard
              key={deal.itadId}
              deal={deal}
              getGameActions={getGameActions}
              onOpenGameDetail={onOpenGameDetail}
            />
          ))}

        {!loading && topDeals.length === 0 && (
          <div className="top-deals__empty">
            <p>{error ? 'Could not load PC deals right now.' : 'No featured PC deals right now.'}</p>
            <button
              type="button"
              className="lr-button lr-button--secondary"
              onClick={reload}
            >
              Retry
            </button>
          </div>
        )}
      </div>
    </section>
  )
}
