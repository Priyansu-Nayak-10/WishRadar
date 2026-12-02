import React, { useState, useMemo } from 'react'
import { BrandLogo } from '../components/BrandLogo'
import AuthLeftPanel from '../components/AuthLeftPanel'
import { supabase, hasSupabaseConfig, getAuthRedirectUrl } from '../lib/supabase'
import { ArrowLeftIcon } from '../components/icons'

/**
 * AuthPage
 * Split screen sign-in / sign-up / forgot password view.
 * - Left panel: AuthLeftPanel (hidden on screens under 900px).
 * - Right panel: Tidy form card with plain inline "Back to home" link, neutral social buttons,
 *   tighter spacing to avoid vertical scrolling on laptops, and inline validation.
 */
function formatAuthError(err, fallback) {
  const msg = String(err?.message || '').trim()
  if (/failed to fetch|networkerror|load failed/i.test(msg)) {
    return 'Unable to reach the sign-in server. Please check your connection or try again.'
  }
  return fallback
}

export default function AuthPage({ initialMode = 'signin', onAuthSuccess, onBackToLanding, onNavigate }) {
  const [mode, setMode] = useState(initialMode) // 'signin' | 'signup' | 'forgot'
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState({ text: '', type: '' }) // type: 'error' | 'success' | 'info'
  const [validationErrors, setValidationErrors] = useState({})

  // Password strength calculation for sign up
  const passwordStrength = useMemo(() => {
    if (!password) return { score: 0, label: '', color: '' }
    let score = 0
    if (password.length >= 6) score += 1
    if (password.length >= 10) score += 1
    if (/[A-Z]/.test(password)) score += 1
    if (/[0-9]/.test(password)) score += 1
    if (/[^A-Za-z0-9]/.test(password)) score += 1

    if (score <= 1) return { score: 1, label: 'Weak', color: 'var(--danger)' }
    if (score <= 3) return { score: 2, label: 'Moderate', color: 'var(--warning)' }
    return { score: 3, label: 'Strong', color: 'var(--success)' }
  }, [password])

  const validateForm = () => {
    const errors = {}
    const trimmedEmail = email.trim()

    if (!trimmedEmail) {
      errors.email = 'Email address is required.'
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errors.email = 'Please enter a valid email address.'
    }

    if (mode !== 'forgot') {
      if (!password) {
        errors.password = 'Password is required.'
      } else if (password.length < 6) {
        errors.password = 'Password must be at least 6 characters long.'
      }
    }

    if (mode === 'signup' && !name.trim()) {
      errors.name = 'Please provide your name or gamertag.'
    }

    setValidationErrors(errors)
    return Object.keys(errors).length === 0
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setMessage({ text: '', type: '' })

    if (!validateForm()) return
    if (!hasSupabaseConfig || !supabase) {
      setMessage({
        text: 'Authentication is currently unavailable. Supabase environment variables are missing.',
        type: 'error',
      })
      return
    }

    setLoading(true)

    try {
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              full_name: name.trim(),
            },
            emailRedirectTo: getAuthRedirectUrl(),
          },
        })
        if (error) throw error

        if (data?.session) {
          setMessage({ text: 'Account created! Welcome to WishRadar.', type: 'success' })
          if (onAuthSuccess) onAuthSuccess(data.session)
        } else {
          setMessage({
            text: 'Account created! Please check your email to confirm your account before signing in.',
            type: 'success',
          })
          setMode('signin')
          setPassword('')
        }
      } else if (mode === 'signin') {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        })
        if (error) throw error

        setMessage({ text: 'Signed in successfully!', type: 'success' })
        if (onAuthSuccess) onAuthSuccess(data.session)
      } else if (mode === 'forgot') {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: getAuthRedirectUrl(),
        })
        if (error) throw error

        setMessage({
          text: 'If an account exists for this email, password reset instructions will be sent.',
          type: 'success',
        })
      }
    } catch (err) {
      setMessage({
        text: formatAuthError(
          err,
          mode === 'signin'
            ? 'Invalid email or password. Please try again.'
            : mode === 'signup'
              ? 'Unable to create an account with those details. Please check your information or try signing in.'
              : 'Password reset could not be requested. Please try again later.'
        ),
        type: 'error',
      })
    } finally {
      setLoading(false)
    }
  }

  const handleGoogleSignIn = async () => {
    setMessage({ text: '', type: '' })
    if (!hasSupabaseConfig || !supabase) {
      setMessage({ text: 'Supabase is not configured.', type: 'error' })
      return
    }

    setLoading(true)
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: getAuthRedirectUrl(),
        },
      })
      if (error) throw error
    } catch (err) {
      setMessage({
        text: formatAuthError(err, 'Google sign-in failed.'),
        type: 'error',
      })
      setLoading(false)
    }
  }

  const handleFacebookSignIn = async () => {
    setMessage({ text: '', type: '' })
    if (!hasSupabaseConfig || !supabase) {
      setMessage({ text: 'Supabase is not configured.', type: 'error' })
      return
    }

    setLoading(true)
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'facebook',
        options: {
          redirectTo: getAuthRedirectUrl(),
        },
      })
      if (error) throw error
    } catch (err) {
      setMessage({
        text: formatAuthError(err, 'Facebook sign-in could not be completed. Please try another method.'),
        type: 'error',
      })
      setLoading(false)
    }
  }

  return (
    <div className="wr-auth-page">
      <div className="wr-auth-layout">
        {/* Left Side: Showcase Panel (Hidden on screens under 900px) */}
        <AuthLeftPanel />

        {/* Right Side: Form Card Panel */}
        <div className="wr-auth-card-panel">
          <div className="wr-auth-card">
            {/* Plain inline "Back to home" link at the top of the right panel */}
            {onBackToLanding && (
              <div className="wr-auth-back-wrap">
                <button
                  type="button"
                  className="wr-auth-back-link"
                  onClick={onBackToLanding}
                  aria-label="Back to home"
                >
                  <ArrowLeftIcon size={14} />
                  <span>Back to home</span>
                </button>
              </div>
            )}

            <div className="wr-auth-card-header">
              <div className="wr-auth-card-logo sm:hidden">
                <BrandLogo variant="stacked" />
              </div>

              {mode === 'forgot' ? (
                <>
                  <h1 className="wr-auth-card-title">Reset your password</h1>
                  <p className="wr-auth-card-subtitle">
                    Enter your email and we'll send a password recovery link.
                  </p>
                </>
              ) : (
                <>
                  <h1 className="wr-auth-card-title">
                    {mode === 'signup' ? 'Create your account' : 'Welcome back'}
                  </h1>
                  <p className="wr-auth-card-subtitle">
                    {mode === 'signup'
                      ? 'Track deals, free giveaways, and get instant alerts.'
                      : 'Sign in to access your wishlist, library, and alerts.'}
                  </p>
                </>
              )}
            </div>

            {/* Mode Switch Tabs (Sign In / Sign Up) */}
            {mode !== 'forgot' && (
              <div className="wr-auth-tabs" role="tablist" aria-label="Sign in or Sign up">
                <button
                  type="button"
                  role="tab"
                  className={`wr-auth-tab ${mode === 'signin' ? 'is-active' : ''}`}
                  aria-selected={mode === 'signin'}
                  onClick={() => {
                    setMode('signin')
                    setMessage({ text: '', type: '' })
                    setValidationErrors({})
                  }}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  role="tab"
                  className={`wr-auth-tab ${mode === 'signup' ? 'is-active' : ''}`}
                  aria-selected={mode === 'signup'}
                  onClick={() => {
                    setMode('signup')
                    setMessage({ text: '', type: '' })
                    setValidationErrors({})
                  }}
                >
                  Sign up
                </button>
              </div>
            )}

            {/* Social Logins: Google first, Facebook second, same neutral card style */}
            {mode !== 'forgot' && (
              <div className="wr-auth-socials">
                <button
                  type="button"
                  className="wr-auth-social-btn"
                  onClick={handleGoogleSignIn}
                  disabled={loading}
                >
                  <svg className="wr-social-icon" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                  <span>Continue with Google</span>
                </button>

                <button
                  type="button"
                  className="wr-auth-social-btn"
                  onClick={handleFacebookSignIn}
                  disabled
                  aria-label="Facebook sign-in coming soon"
                  title="Facebook sign-in coming soon"
                >
                  <svg className="wr-social-icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" />
                  </svg>
                  <span>Facebook sign-in (coming soon)</span>
                </button>

                <p className="wr-auth-terms-note">
                  By continuing you confirm you are 18 or older and agree to the{' '}
                  <a
                    href="/terms"
                    className="wr-auth-terms-link"
                    onClick={(e) => {
                      e.preventDefault()
                      if (onNavigate) {
                        onNavigate('terms')
                      } else {
                        window.location.href = '/terms'
                      }
                    }}
                  >
                    Terms
                  </a>{' '}
                  and{' '}
                  <a
                    href="/privacy"
                    className="wr-auth-terms-link"
                    onClick={(e) => {
                      e.preventDefault()
                      if (onNavigate) {
                        onNavigate('privacy')
                      } else {
                        window.location.href = '/privacy'
                      }
                    }}
                  >
                    Privacy Policy
                  </a>.
                  {mode === 'signup' && (
                    <>
                      {' '}Read our{' '}
                      <a
                        href="/data-deletion"
                        className="wr-auth-terms-link"
                        onClick={(e) => {
                          e.preventDefault()
                          if (onNavigate) {
                            onNavigate('data-deletion')
                          } else {
                            window.location.href = '/data-deletion'
                          }
                        }}
                      >
                        Data Deletion page
                      </a>.
                    </>
                  )}
                </p>
              </div>
            )}

            {mode !== 'forgot' && (
              <div className="wr-auth-divider">
                <span>or use your email</span>
              </div>
            )}

            {/* Notification / Message banner */}
            {message.text && (
              <div
                className={`wr-auth-message wr-auth-message--${message.type}`}
                role={message.type === 'error' ? 'alert' : 'status'}
              >
                {message.text}
              </div>
            )}

            {/* Main Form */}
            <form className="wr-auth-form" onSubmit={handleSubmit} noValidate>
              {mode === 'signup' && (
                <div className="wr-auth-field">
                  <label htmlFor="auth-name" className="wr-auth-label">
                    Name / Gamertag
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    className={`wr-auth-input ${validationErrors.name ? 'is-invalid' : ''}`}
                    placeholder="e.g. CommanderShepard"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value)
                      if (validationErrors.name) setValidationErrors((v) => ({ ...v, name: '' }))
                    }}
                    autoComplete="name"
                    required
                  />
                  {validationErrors.name && (
                    <span className="wr-auth-error-hint">{validationErrors.name}</span>
                  )}
                </div>
              )}

              <div className="wr-auth-field">
                <label htmlFor="auth-email" className="wr-auth-label">
                  Email address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  className={`wr-auth-input ${validationErrors.email ? 'is-invalid' : ''}`}
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value)
                    if (validationErrors.email) setValidationErrors((v) => ({ ...v, email: '' }))
                  }}
                  autoComplete="email"
                  required
                />
                {validationErrors.email && (
                  <span className="wr-auth-error-hint">{validationErrors.email}</span>
                )}
              </div>

              {mode !== 'forgot' && (
                <div className="wr-auth-field">
                  <div className="wr-auth-field-header">
                    <label htmlFor="auth-password" className="wr-auth-label">
                      Password
                    </label>
                    {mode === 'signin' && (
                      <button
                        type="button"
                        className="wr-auth-forgot-link"
                        onClick={() => {
                          setMode('forgot')
                          setMessage({ text: '', type: '' })
                          setValidationErrors({})
                        }}
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>

                  <div className="wr-auth-password-wrapper">
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      className={`wr-auth-input ${validationErrors.password ? 'is-invalid' : ''}`}
                      placeholder={mode === 'signup' ? 'Create a secure password' : 'Enter your password'}
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value)
                        if (validationErrors.password) setValidationErrors((v) => ({ ...v, password: '' }))
                      }}
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      required
                    />
                    <button
                      type="button"
                      className="wr-auth-password-toggle"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? 'Hide' : 'Show'}
                    </button>
                  </div>

                  {validationErrors.password && (
                    <span className="wr-auth-error-hint">{validationErrors.password}</span>
                  )}

                  {/* Password Strength Meter (Sign Up Only) */}
                  {mode === 'signup' && password.length > 0 && (
                    <div className="wr-auth-strength-meter">
                      <div className="wr-auth-strength-bars">
                        <span
                          className={`wr-auth-strength-bar ${passwordStrength.score >= 1 ? 'is-active' : ''}`}
                          style={{ backgroundColor: passwordStrength.score >= 1 ? passwordStrength.color : undefined }}
                        />
                        <span
                          className={`wr-auth-strength-bar ${passwordStrength.score >= 2 ? 'is-active' : ''}`}
                          style={{ backgroundColor: passwordStrength.score >= 2 ? passwordStrength.color : undefined }}
                        />
                        <span
                          className={`wr-auth-strength-bar ${passwordStrength.score >= 3 ? 'is-active' : ''}`}
                          style={{ backgroundColor: passwordStrength.score >= 3 ? passwordStrength.color : undefined }}
                        />
                      </div>
                      <span className="wr-auth-strength-label" style={{ color: passwordStrength.color }}>
                        Password strength: {passwordStrength.label}
                      </span>
                    </div>
                  )}
                </div>
              )}

              <button
                type="submit"
                className="wr-auth-submit-btn"
                disabled={loading}
              >
                {loading
                  ? 'Please wait...'
                  : mode === 'signup'
                  ? 'Create account'
                  : mode === 'signin'
                  ? 'Sign in'
                  : 'Send recovery link'}
              </button>

              {mode === 'signup' && (
                <p className="wr-auth-terms-note">
                  By continuing you confirm you are 18 or older and agree to the{' '}
                  <a
                    href="/terms"
                    className="wr-auth-terms-link"
                    onClick={(e) => {
                      e.preventDefault()
                      if (onNavigate) {
                        onNavigate('terms')
                      } else {
                        window.location.href = '/terms'
                      }
                    }}
                  >
                    Terms
                  </a>{' '}
                  and{' '}
                  <a
                    href="/privacy"
                    className="wr-auth-terms-link"
                    onClick={(e) => {
                      e.preventDefault()
                      if (onNavigate) {
                        onNavigate('privacy')
                      } else {
                        window.location.href = '/privacy'
                      }
                    }}
                  >
                    Privacy Policy
                  </a>.
                  {' '}Read our{' '}
                  <a
                    href="/data-deletion"
                    className="wr-auth-terms-link"
                    onClick={(e) => {
                      e.preventDefault()
                      if (onNavigate) {
                        onNavigate('data-deletion')
                      } else {
                        window.location.href = '/data-deletion'
                      }
                    }}
                  >
                    Data Deletion page
                  </a>.
                </p>
              )}
            </form>

            {/* Footer switcher */}
            <div className="wr-auth-card-footer">
              {mode === 'forgot' ? (
                <button
                  type="button"
                  className="wr-auth-link"
                  onClick={() => {
                    setMode('signin')
                    setMessage({ text: '', type: '' })
                    setValidationErrors({})
                  }}
                >
                  ← Back to Sign in
                </button>
              ) : mode === 'signin' ? (
                <p>
                  Don't have an account?{' '}
                  <button
                    type="button"
                    className="wr-auth-link"
                    onClick={() => {
                      setMode('signup')
                      setMessage({ text: '', type: '' })
                      setValidationErrors({})
                    }}
                  >
                    Sign up free
                  </button>
                </p>
              ) : (
                <p>
                  Already have an account?{' '}
                  <button
                    type="button"
                    className="wr-auth-link"
                    onClick={() => {
                      setMode('signin')
                      setMessage({ text: '', type: '' })
                      setValidationErrors({})
                    }}
                  >
                    Sign in
                  </button>
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
