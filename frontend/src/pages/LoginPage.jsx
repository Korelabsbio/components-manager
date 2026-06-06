import { useState } from 'react'
import {
  Box, Card, CardContent, Typography, TextField, Button,
  CircularProgress, Alert, InputAdornment, IconButton,
} from '@mui/material'
import VisibilityIcon from '@mui/icons-material/Visibility'
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff'
import LockIcon from '@mui/icons-material/Lock'
import { api } from '../api'

export default function LoginPage({ onLogin }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  // Setup mode (first user)
  const [setupMode, setSetupMode] = useState(false)
  const [confirmPassword, setConfirmPassword] = useState('')

  const handleLogin = async (e) => {
    e.preventDefault()
    if (!username.trim() || !password.trim()) {
      setError('Inserisci username e password')
      return
    }

    setLoading(true)
    setError('')

    try {
      const res = await api.login(username, password)
      api.setToken(res.token)
      api.setUser(res.user)
      onLogin(res.user)
    } catch (err) {
      setError(err.message)
    }
    setLoading(false)
  }

  const handleSetup = async (e) => {
    e.preventDefault()
    if (!username.trim() || !password.trim()) {
      setError('Inserisci username e password')
      return
    }
    if (password !== confirmPassword) {
      setError('Le password non coincidono')
      return
    }
    if (password.length < 6) {
      setError('La password deve essere almeno 6 caratteri')
      return
    }

    setLoading(true)
    setError('')

    try {
      const res = await api.setup(username, password)
      api.setToken(res.token)
      api.setUser(res.user)
      onLogin(res.user)
    } catch (err) {
      if (err.message.includes('già')) {
        // Users already exist, switch to login mode
        setSetupMode(false)
        setError('Setup già completato. Usa il login.')
      } else {
        setError(err.message)
      }
    }
    setLoading(false)
  }

  return (
    <Box sx={{
      minHeight: '100vh',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      bgcolor: '#0f172a',
      backgroundImage: 'linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #0f172a 100%)',
    }}>
      <Card sx={{ width: 400, borderRadius: 3, boxShadow: '0 8px 32px rgba(0,0,0,0.3)' }}>
        <CardContent sx={{ p: 4 }}>
          {/* Logo */}
          <Box sx={{ textAlign: 'center', mb: 3 }}>
            <Box sx={{
              width: 56, height: 56, bgcolor: '#059669', borderRadius: '14px',
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 0 0 4px rgba(5,150,105,0.15), 0 4px 12px rgba(5,150,105,0.2)',
              mb: 2,
            }}>
              <Typography sx={{ color: '#fff', fontWeight: 700, fontSize: 20 }}>CM</Typography>
            </Box>
            <Typography variant="h6" fontWeight={600} sx={{ color: '#1e293b' }}>
              Components Manager
            </Typography>
            <Typography variant="body2" sx={{ color: '#94a3b8', fontSize: 12, fontFamily: 'monospace' }}>
              KiCad Database Library Manager
            </Typography>
          </Box>

          {/* Toggle setup/login */}
          {!setupMode ? (
            <>
              <Typography variant="subtitle2" sx={{ color: '#64748b', mb: 2, textAlign: 'center' }}>
                Accedi al tuo account
              </Typography>

              <Box component="form" onSubmit={handleLogin} sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <TextField size="small" label="Username" fullWidth autoFocus
                  value={username} onChange={e => setUsername(e.target.value)} />
                <TextField size="small" label="Password" fullWidth
                  type={showPassword ? 'text' : 'password'}
                  value={password} onChange={e => setPassword(e.target.value)}
                  InputProps={{
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton size="small" onClick={() => setShowPassword(!showPassword)}>
                          {showPassword ? <VisibilityOffIcon fontSize="small" /> : <VisibilityIcon fontSize="small" />}
                        </IconButton>
                      </InputAdornment>
                    ),
                  }} />
                {error && <Alert severity="error" sx={{ fontSize: 13 }}>{error}</Alert>}
                <Button type="submit" variant="contained" fullWidth disabled={loading}
                  startIcon={loading ? <CircularProgress size={18} color="inherit" /> : <LockIcon />}
                  sx={{ py: 1.2, bgcolor: '#059669', '&:hover': { bgcolor: '#047857' }, fontWeight: 600, fontSize: 14 }}>
                  {loading ? 'Accesso...' : 'Accedi'}
                </Button>
              </Box>

              <Typography sx={{ fontSize: 12, color: '#cbd5e1', textAlign: 'center', mt: 2, cursor: 'pointer', '&:hover': { color: '#94a3b8' } }}
                onClick={() => { setSetupMode(true); setError('') }}>
                Primo accesso? Crea l'account admin
              </Typography>
            </>
          ) : (
            <>
              <Typography variant="subtitle2" sx={{ color: '#64748b', mb: 2, textAlign: 'center' }}>
                Crea il primo account amministratore
              </Typography>

              <Box component="form" onSubmit={handleSetup} sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <TextField size="small" label="Username admin" fullWidth autoFocus
                  value={username} onChange={e => setUsername(e.target.value)} />
                <TextField size="small" label="Password" fullWidth
                  type={showPassword ? 'text' : 'password'}
                  value={password} onChange={e => setPassword(e.target.value)}
                  InputProps={{
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton size="small" onClick={() => setShowPassword(!showPassword)}>
                          {showPassword ? <VisibilityOffIcon fontSize="small" /> : <VisibilityIcon fontSize="small" />}
                        </IconButton>
                      </InputAdornment>
                    ),
                  }} />
                <TextField size="small" label="Conferma password" fullWidth
                  type={showPassword ? 'text' : 'password'}
                  value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} />
                {error && <Alert severity="error" sx={{ fontSize: 13 }}>{error}</Alert>}
                <Button type="submit" variant="contained" fullWidth disabled={loading}
                  startIcon={loading ? <CircularProgress size={18} color="inherit" /> : null}
                  sx={{ py: 1.2, bgcolor: '#2563eb', '&:hover': { bgcolor: '#1d4ed8' }, fontWeight: 600, fontSize: 14 }}>
                  {loading ? 'Creazione...' : 'Crea account admin'}
                </Button>
              </Box>

              <Typography sx={{ fontSize: 12, color: '#cbd5e1', textAlign: 'center', mt: 2, cursor: 'pointer', '&:hover': { color: '#94a3b8' } }}
                onClick={() => { setSetupMode(false); setError('') }}>
                Hai già un account? Accedi
              </Typography>
            </>
          )}
        </CardContent>
      </Card>
    </Box>
  )
}
