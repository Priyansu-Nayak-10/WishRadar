import React from 'react'
import SaleCalendar from '../components/SaleCalendar'
import { STORE_SLUGS } from '../lib/dealsData'

export default function SalesPage({ onNavigate }) {
  function handleBrowseDeals(sale) {
    const slug = sale?.dealStoreId ? STORE_SLUGS[sale.dealStoreId] : ''
    const search = slug ? `?store=${encodeURIComponent(slug)}` : ''
    onNavigate?.('deals', search)
  }

  return (
    <div className="mx-auto w-full max-w-[1280px] px-4 sm:px-6 pt-2 sm:pt-4 pb-6">
      <SaleCalendar onBrowseDeals={handleBrowseDeals} headingAs="h1" />
    </div>
  )
}
