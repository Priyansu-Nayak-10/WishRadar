import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  handleDeleteAccountRequest,
  USER_TABLES_TO_DELETE,
  USER_DATA_TABLES_TO_RESET,
} from '../../../supabase/functions/delete-account/handler.mjs'

function makeEnv() {
  const map = {
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_ANON_KEY: 'anon-key',
    SUPABASE_SERVICE_ROLE_KEY: 'service-role-key',
  }
  return { get: (k) => map[k] }
}

function makeMockClients({
  userId = 'user-123',
  adminRow = null,
  adminError = null,
  adminThrows = false,
} = {}) {
  const deletedTables = []
  const deletedAuthUsers = []

  const createClient = (_url, key) => {
    if (key === 'anon-key') {
      return {
        auth: {
          getUser: async () => ({ data: { user: { id: userId } }, error: null }),
        },
      }
    }

    return {
      from(table) {
        return {
          select() {
            return {
              eq() {
                return {
                  maybeSingle: async () => {
                    if (adminThrows) throw new Error('Network failure')
                    if (table === 'admin_users') {
                      return { data: adminRow, error: adminError }
                    }
                    return { data: null, error: null }
                  },
                }
              },
            }
          },
          delete() {
            return {
              eq: async (col, val) => {
                deletedTables.push({ table, col, val })
                return { error: null }
              },
            }
          },
        }
      },
      auth: {
        admin: {
          deleteUser: async (id) => {
            deletedAuthUsers.push(id)
            return { error: null }
          },
        },
      },
    }
  }

  return { createClient, deletedTables, deletedAuthUsers }
}

function makeRequest(body) {
  return new Request('https://example.supabase.co/functions/v1/delete-account', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer test-jwt',
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  })
}

describe('delete-account Edge Function admin protection', () => {
  it('refuses full account deletion with 403 for admin users BEFORE deleting anything', async () => {
    const { createClient, deletedTables, deletedAuthUsers } = makeMockClients({
      userId: 'admin-1',
      adminRow: { user_id: 'admin-1' },
    })

    const res = await handleDeleteAccountRequest(makeRequest(), {
      createClient,
      env: makeEnv(),
    })
    const json = await res.json()

    assert.equal(res.status, 403)
    assert.match(json.error, /Admin accounts cannot be deleted/i)
    assert.deepEqual(deletedTables, [])
    assert.deepEqual(deletedAuthUsers, [])
  })

  it('refuses full account deletion when admin check returns a database error', async () => {
    const { createClient, deletedTables, deletedAuthUsers } = makeMockClients({
      userId: 'user-2',
      adminError: { message: 'relation admin_users error' },
    })

    const res = await handleDeleteAccountRequest(makeRequest(), {
      createClient,
      env: makeEnv(),
    })

    assert.equal(res.status, 500)
    assert.deepEqual(deletedTables, [])
    assert.deepEqual(deletedAuthUsers, [])
  })

  it('refuses full account deletion when admin check throws unexpectedly', async () => {
    const { createClient, deletedTables, deletedAuthUsers } = makeMockClients({
      userId: 'user-3',
      adminThrows: true,
    })

    const res = await handleDeleteAccountRequest(makeRequest(), {
      createClient,
      env: makeEnv(),
    })

    assert.equal(res.status, 500)
    assert.deepEqual(deletedTables, [])
    assert.deepEqual(deletedAuthUsers, [])
  })

  it('allows full account deletion for normal (non-admin) users without touching admin_users', async () => {
    const { createClient, deletedTables, deletedAuthUsers } = makeMockClients({
      userId: 'user-normal',
      adminRow: null,
      adminError: null,
    })

    const res = await handleDeleteAccountRequest(makeRequest(), {
      createClient,
      env: makeEnv(),
    })
    const json = await res.json()

    assert.equal(res.status, 200)
    assert.equal(json.ok, true)
    assert.deepEqual(
      deletedTables.map((d) => d.table),
      USER_TABLES_TO_DELETE
    )
    assert.equal(
      deletedTables.some((d) => d.table === 'admin_users'),
      false
    )
    assert.deepEqual(deletedAuthUsers, ['user-normal'])
  })

  it('allows mode data_only for admin users and never touches admin_users or auth.users', async () => {
    const { createClient, deletedTables, deletedAuthUsers } = makeMockClients({
      userId: 'admin-1',
      adminRow: { user_id: 'admin-1' },
    })

    const res = await handleDeleteAccountRequest(makeRequest({ mode: 'data_only' }), {
      createClient,
      env: makeEnv(),
    })
    const json = await res.json()

    assert.equal(res.status, 200)
    assert.equal(json.ok, true)
    assert.equal(json.mode, 'data_only')
    assert.deepEqual(
      deletedTables.map((d) => d.table),
      USER_DATA_TABLES_TO_RESET
    )
    assert.equal(
      deletedTables.some((d) => d.table === 'admin_users'),
      false
    )
    assert.deepEqual(deletedAuthUsers, [])
  })
})
