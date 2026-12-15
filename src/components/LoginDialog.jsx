import { useEffect, useState } from 'react'
import { fetchSalesNames, loginAdmin, loginSales } from '../services/deckService'
import { Button } from './ui/button'
import { Input, NativeSelect } from './ui/input'
import { Label } from './ui/label'
import { Sheet, SheetContent } from './ui/sheet'
import { Tabs, TabsList, TabsTrigger } from './ui/tabs'

// Memakai sistem login lama: sales = nama + password (fungsi lp_sales_login),
// admin = Supabase Auth (email + password) yang terdaftar di lp_admin.
export function LoginDialog({ open, onOpenChange, onSession }) {
  const [tab, setTab] = useState('sales')
  const [names, setNames] = useState([])
  const [name, setName] = useState('')
  const [pass, setPass] = useState('')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(() => {
    if (open && names.length === 0) fetchSalesNames().then(setNames).catch(() => {})
  }, [open, names.length])

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try {
      if (tab === 'sales') {
        const d = await loginSales(name, pass)
        if (!d) return setErr('Nama atau password salah, atau akses dihentikan admin.')
        onSession({ role: 'sales', name, pass })
      } else {
        await loginAdmin(email.trim(), pass)
        onSession({ role: 'admin', email: email.trim() })
      }
      setPass('')
      onOpenChange(false)
    } catch (e2) {
      setErr(e2.message || 'Gagal masuk.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="center" title="Masuk untuk mengedit">
        <form onSubmit={submit} className="space-y-4">
          <Tabs value={tab} onValueChange={(v) => { setTab(v); setErr(''); setPass('') }}>
            <TabsList>
              <TabsTrigger value="sales" className="flex-1">Sales</TabsTrigger>
              <TabsTrigger value="admin" className="flex-1">Admin</TabsTrigger>
            </TabsList>
          </Tabs>
          {tab === 'sales' ? (
            <div className="space-y-1.5">
              <Label htmlFor="lg-name">Nama</Label>
              <NativeSelect id="lg-name" value={name} onChange={(e) => setName(e.target.value)} required>
                <option value="">Pilih nama…</option>
                {names.map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </NativeSelect>
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="lg-email">Email admin</Label>
              <Input id="lg-email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="lg-pass">Password</Label>
            <Input id="lg-pass" type="password" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} required />
          </div>
          {err && <p className="text-sm text-red-600">{err}</p>}
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? 'Memeriksa…' : 'Masuk'}
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  )
}
