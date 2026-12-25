import { formatDealPrice } from '../../lib/dealsData'
import { formatIndiaStorePrice, getIndiaStoreMeta } from '../../lib/indiaStores'

export default function ModalEditionsSection({ otherEditions = [], onSelectEdition }) {
  if (!Array.isArray(otherEditions) || otherEditions.length === 0) return null

  return (
    <div className="gdm-editions-section">
      <div className="gdm-editions-head">
        <div className="gdm-section-label">OTHER EDITIONS &amp; BUNDLES</div>
        <span className="gdm-editions-count">
          {otherEditions.length} related {otherEditions.length === 1 ? 'edition' : 'editions'}
        </span>
      </div>
      <div className="gdm-editions">
        {otherEditions.map((ed) => {
          const isBundle = ed.editionTone === 'bundle'
          return (
            <button
              key={ed.itadId}
              type="button"
              className={`gdm-ed ${isBundle ? 'gdm-ed--bundle' : ''}`}
              onClick={() => onSelectEdition(ed)}
            >
              <div className="gdm-ed__top">
                {ed.editionLabel && ed.editionLabel !== 'Base Game' ? (
                  <span
                    className={`gdm-tg ${isBundle ? 'gdm-tg--bundle' : 'gdm-tg--definitive'}`}
                  >
                    {ed.editionLabel}
                  </span>
                ) : (
                  <span className="gdm-tg gdm-tg--standard">Standard</span>
                )}
                {ed.bestPrice?.cut > 0 && (
                  <span className="gdm-dc">-{ed.bestPrice.cut}%</span>
                )}
              </div>
              <div className="gdm-ed__body">
                <span className="gdm-ed__title">{ed.title}</span>
                <span className="gdm-ed__price">
                  {ed.bestPrice ? (
                    <>
                      <span className="gdm-ed__now">
                        {formatIndiaStorePrice(
                          formatDealPrice(ed.bestPrice.price),
                          Boolean(
                            ed.bestPrice.isApproximate ??
                              getIndiaStoreMeta(ed.bestPrice.storeId, ed.bestPrice.store).isApproximate
                          )
                        )}
                      </span>
                      <span className="gdm-ed__store">
                        {ed.bestPrice.cut > 0
                          ? `Best on ${ed.bestPrice.store || 'Store'}`
                          : ed.bestPrice.store || 'Store'}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="gdm-ed__none">No deal</span>
                      <span className="gdm-ed__inspect">Inspect →</span>
                    </>
                  )}
                </span>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
