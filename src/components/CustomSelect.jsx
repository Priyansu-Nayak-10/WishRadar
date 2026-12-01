import { useEffect, useId, useRef, useState } from 'react'
import { CheckIcon, ChevronDownIcon } from './icons'

/**
 * Keyboard-accessible custom dropdown with solid surface styling and optional item counts.
 */
export default function CustomSelect({
  options = [],
  value,
  onChange,
  ariaLabel,
  className = '',
  prefixLabel = '',
}) {
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const rootRef = useRef(null)
  const triggerRef = useRef(null)
  const listRef = useRef(null)
  const listboxId = useId()

  const selectedIndex = Math.max(
    0,
    options.findIndex((opt) => opt.value === value)
  )
  const selectedOption = options[selectedIndex] || options[0]

  useEffect(() => {
    if (!open) return undefined
    const handleOutside = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('touchstart', handleOutside)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('touchstart', handleOutside)
    }
  }, [open])

  useEffect(() => {
    if (!open || !listRef.current) return
    const activeEl = listRef.current.children[activeIndex]
    if (activeEl && typeof activeEl.scrollIntoView === 'function') {
      activeEl.scrollIntoView({ block: 'nearest' })
    }
  }, [open, activeIndex])

  const openMenu = (startIdx = selectedIndex) => {
    setActiveIndex(Math.max(0, Math.min(options.length - 1, startIdx)))
    setOpen(true)
  }

  const selectOption = (opt) => {
    if (!opt) return
    onChange?.(opt.value)
    setOpen(false)
    triggerRef.current?.focus({ preventScroll: true })
  }

  const handleKeyDown = (e) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        openMenu(selectedIndex)
      }
      return
    }

    if (e.key === 'Escape') {
      e.preventDefault()
      setOpen(false)
      triggerRef.current?.focus({ preventScroll: true })
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActiveIndex((idx) => (idx + 1) % Math.max(1, options.length))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActiveIndex((idx) => (idx - 1 + options.length) % Math.max(1, options.length))
    } else if (e.key === 'Home') {
      e.preventDefault()
      setActiveIndex(0)
    } else if (e.key === 'End') {
      e.preventDefault()
      setActiveIndex(Math.max(0, options.length - 1))
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      selectOption(options[activeIndex])
    } else if (e.key === 'Tab') {
      setOpen(false)
    }
  }

  const displayText = selectedOption
    ? selectedOption.count != null && selectedOption.value !== 'all'
      ? `${selectedOption.label} (${selectedOption.count})`
      : selectedOption.label
    : ''

  return (
    <div
      ref={rootRef}
      className={`wr-dropdown ${open ? 'is-open' : ''} ${className}`.trim()}
      onKeyDown={handleKeyDown}
    >
      <button
        ref={triggerRef}
        type="button"
        className="wr-dropdown__trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-label={ariaLabel}
        onClick={() => (open ? setOpen(false) : openMenu(selectedIndex))}
      >
        <span className="wr-dropdown__value">
          {prefixLabel && <span className="wr-dropdown__prefix">{prefixLabel}</span>}
          <span className="wr-dropdown__label">{displayText}</span>
        </span>
        <ChevronDownIcon size={15} className="wr-dropdown__chevron" />
      </button>

      {open && (
        <ul
          ref={listRef}
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          className="wr-dropdown__menu"
        >
          {options.map((opt, idx) => {
            const isSelected = opt.value === value
            const isActive = idx === activeIndex
            return (
              <li
                key={opt.value}
                role="option"
                aria-selected={isSelected}
                className={`wr-dropdown__option ${isSelected ? 'is-selected' : ''} ${isActive ? 'is-highlighted' : ''}`}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => selectOption(opt)}
              >
                <span className="wr-dropdown__opt-label">
                  {opt.label}
                  {opt.count != null && (
                    <span className="wr-dropdown__opt-count">({opt.count})</span>
                  )}
                </span>
                {isSelected && <CheckIcon size={14} strokeWidth={2.5} />}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
