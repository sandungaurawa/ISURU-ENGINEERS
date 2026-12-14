
import dotenv from 'dotenv'
import bcrypt from 'bcryptjs'
import { createClient } from '@supabase/supabase-js'

dotenv.config({ path: '.env.local' })

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
const password = process.env.INITIAL_ADMIN_PASSWORD

if (!supabaseUrl || !serviceKey || !password) {
  throw new Error('Missing required environment variables.')
}

if (password.length < 8) {
  throw new Error('Admin password must be at least 8 characters.')
}

const supabase = createClient(supabaseUrl, serviceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
})

async function createAdmin() {
  const { data: existingUser, error: lookupError } = await supabase
    .from('app_users')
    .select('id, username')
    .ilike('username', 'admin')
    .maybeSingle()

  if (lookupError) throw lookupError

  if (existingUser) {
    console.log('An admin username already exists. No changes made.')
    return
  }

  const passwordHash = await bcrypt.hash(password, 12)

  const { error } = await supabase
    .from('app_users')
    .insert({
      username: 'admin',
      password_hash: passwordHash,
      role: 'admin',
      status: 'approved',
      must_change_password: true,
    })

  if (error) throw error

  console.log('Initial admin account created successfully.')
  console.log('Username: admin')
  console.log('Change the temporary password after first login.')
}

createAdmin().catch((error) => {
  console.error('Admin creation failed:', error.message)
  process.exitCode = 1
})
