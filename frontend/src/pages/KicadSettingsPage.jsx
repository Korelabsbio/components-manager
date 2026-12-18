import { useState, useEffect } from 'react'
import {
  Box, Card, Typography, TextField, Button, Alert, CircularProgress,
  Divider, InputAdornment, IconButton, MenuItem,
} from '@mui/material'
import SaveIcon from '@mui/icons-material/Save'
import DownloadIcon from '@mui/icons-material/Download'
import VisibilityIcon from '@mui/icons-material/Visibility'
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff'
import { api } from '../api'
import { useT } from '../i18n'

const EMPTY = {
  type: 'odbc', dsn: '', username: '', password: '',
  timeout_seconds: 2, connection_string: '',
}

export default function KicadSettingsPage({ showToast, user }) {
  const t = useT()
  const [source, setSource] = useState(EMPTY)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [file, setFile] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [showPw, setShowPw] = useState(false)

  const isAdmin = user?.role === 'admin'

  useEffect(() => {
    api.getDblSettings()
      .then(cfg => {
        setSource({ ...EMPTY, ...cfg.source })
        setName(cfg.name || '')
        setDescription(cfg.description || '')
        setFile(cfg.settings_file || '')
      })
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

  const set = (k) => (e) => setSource(prev => ({ ...prev, [k]: e.target.value }))

  const handleSave = async () => {
    setSaving(true); setError('')
    try {
      const cfg = await api.saveDblSettings({ source, name, description })
      setSource({ ...EMPTY, ...cfg.source })
      showToast?.(t('dbl.saved'), 'success')
    } catch (e) {
      setError(e.message)
    }
    setSaving(false)
  }

  if (loading) {
    return <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}><CircularProgress /></Box>
  }

  return (
    <Box sx={{ maxWidth: 760, mx: 'auto' }}>
      <Typography variant="h6" sx={{ fontWeight: 600, mb: 0.5 }}>{t('dbl.title')}</Typography>
      <Typography sx={{ fontSize: 13, color: '#64748b', mb: 2 }}>{t('dbl.subtitle')}</Typography>

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {!isAdmin && <Alert severity="info" sx={{ mb: 2 }}>{t('dbl.readonly_notice')}</Alert>}

      <Card variant="outlined" sx={{ p: 3, borderRadius: 2 }}>
        <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '.05em', mb: 2 }}>
          {t('dbl.section_source')}
        </Typography>

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
          <TextField select size="small" label="type" value={source.type} disabled
            helperText={t('dbl.help_type')}>
            <MenuItem value="odbc">odbc</MenuItem>
          </TextField>

          <TextField size="small" label="dsn" value={source.dsn} onChange={set('dsn')}
            disabled={!isAdmin} placeholder="KiCad_Components" helperText={t('dbl.help_dsn')} />

          <TextField size="small" label="username" value={source.username} onChange={set('username')}
            disabled={!isAdmin} autoComplete="off" helperText={t('dbl.help_username')} />

          <TextField size="small" label="password" value={source.password} onChange={set('password')}
            disabled={!isAdmin} autoComplete="new-password"
            type={showPw ? 'text' : 'password'}
            helperText={t('dbl.help_password')}
            InputProps={{
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton size="small" onClick={() => setShowPw(v => !v)}>
                    {showPw ? <VisibilityOffIcon sx={{ fontSize: 18 }} /> : <VisibilityIcon sx={{ fontSize: 18 }} />}
                  </IconButton>
                </InputAdornment>
              ),
            }} />

          <TextField size="small" label="timeout_seconds" type="number" value={source.timeout_seconds}
            onChange={set('timeout_seconds')} disabled={!isAdmin}
            inputProps={{ min: 0, max: 600 }} helperText={t('dbl.help_timeout')} />

          <TextField size="small" label="connection_string" value={source.connection_string}
            onChange={set('connection_string')} disabled={!isAdmin}
            placeholder="Driver={MariaDB ODBC 3.1 Driver};Server=..."
            helperText={t('dbl.help_connstr')} />
        </Box>

        <Divider sx={{ my: 3 }} />

        <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '.05em', mb: 2 }}>
          {t('dbl.section_library')}
        </Typography>

        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2 }}>
          <TextField size="small" label="name" value={name} onChange={e => setName(e.target.value)} disabled={!isAdmin} />
          <TextField size="small" label="description" value={description} onChange={e => setDescription(e.target.value)} disabled={!isAdmin} />
        </Box>

        {file && (
          <Typography sx={{ fontSize: 11.5, color: '#94a3b8', mt: 2, fontFamily: 'monospace' }}>
            {t('dbl.stored_in')}: {file}
          </Typography>
        )}

        <Box sx={{ display: 'flex', gap: 1.5, mt: 3 }}>
          <Button variant="contained" disableElevation startIcon={saving ? <CircularProgress size={16} color="inherit" /> : <SaveIcon />}
            onClick={handleSave} disabled={!isAdmin || saving}
            sx={{ textTransform: 'none', bgcolor: '#059669', '&:hover': { bgcolor: '#047857' } }}>
            {t('dbl.save')}
          </Button>
          <Button variant="outlined" startIcon={<DownloadIcon />} onClick={() => api.downloadKicadDbl()}
            sx={{ textTransform: 'none' }}>
            {t('kicad.download_dbl')}
          </Button>
        </Box>
      </Card>
    </Box>
  )
}
