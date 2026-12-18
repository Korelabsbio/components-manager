import { useState, useRef } from 'react'
import {
  AppBar, Toolbar, Typography, Button, Box, CircularProgress,
  Menu, MenuItem, ListItemIcon, ListItemText, Divider, Chip, IconButton, Tooltip, Badge,
} from '@mui/material'
import RefreshIcon from '@mui/icons-material/Refresh'
import DownloadIcon from '@mui/icons-material/Download'
import SettingsIcon from '@mui/icons-material/Settings'
import UploadFileIcon from '@mui/icons-material/UploadFile'
import FileDownloadIcon from '@mui/icons-material/FileDownload'
import DescriptionIcon from '@mui/icons-material/Description'
import GridViewIcon from '@mui/icons-material/GridView'
import PersonIcon from '@mui/icons-material/Person'
import LogoutIcon from '@mui/icons-material/Logout'
import ManageAccountsIcon from '@mui/icons-material/ManageAccounts'
import PendingActionsIcon from '@mui/icons-material/PendingActions'
import { useNavigate } from 'react-router-dom'
import LanguageSwitcher from './LanguageSwitcher'
import { useT } from '../i18n'

const ROLE_COLORS = {
  admin: { color: '#dc2626', bg: '#fef2f2' },
  readwrite: { color: '#2563eb', bg: '#eff6ff' },
  readonly: { color: '#64748b', bg: '#f1f5f9' },
}

export default function Navbar({ onRegen, onDownloadDbl, onCsvTemplate, onCsvExport, onCsvImport, activeCatPath, user, onLogout, pendingCount = 0 }) {
  const navigate = useNavigate()
  const t = useT()
  const ROLE_LABELS = {
    admin: { label: t('role.admin'), ...ROLE_COLORS.admin },
    readwrite: { label: t('role.readwrite'), ...ROLE_COLORS.readwrite },
    readonly: { label: t('role.readonly'), ...ROLE_COLORS.readonly },
  }
  const [regenLoading, setRegenLoading] = useState(false)
  const [kicadAnchor, setKicadAnchor] = useState(null)
  const [csvAnchor, setCsvAnchor] = useState(null)
  const [userAnchor, setUserAnchor] = useState(null)
  const fileInputRef = useRef(null)

  const isReadonly = user?.role === 'readonly'

  const handleRegen = async () => {
    setRegenLoading(true)
    try { await onRegen() } finally { setRegenLoading(false) }
  }

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0]
    if (file) onCsvImport(file)
    e.target.value = ''
  }

  const exportLabel = activeCatPath
    ? t('csv.export_cat', { path: activeCatPath })
    : t('csv.export_all')

  const roleCfg = ROLE_LABELS[user?.role] || ROLE_LABELS.readonly

  return (
    <>
      <AppBar position="sticky" elevation={0}
        sx={{ bgcolor: '#0f172a', backgroundImage: 'linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #0f172a 100%)' }}>
        <Toolbar sx={{ py: 1.2, gap: 2.5 }}>

          {/* Logo */}
          <Box onClick={() => navigate('/')}
            sx={{ display: 'flex', alignItems: 'center', gap: 1.5, cursor: 'pointer',
              '&:hover .logo-icon': { transform: 'scale(1.05)', boxShadow: '0 0 0 4px rgba(5,150,105,0.3)' } }}>
            <Box className="logo-icon"
              sx={{ width: 44, height: 44, background: 'linear-gradient(135deg, #059669, #047857)',
                borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                boxShadow: '0 0 0 3px rgba(5,150,105,0.2), 0 2px 8px rgba(5,150,105,0.3)',
                transition: 'transform 0.2s, box-shadow 0.2s' }}>
              <Typography sx={{ color: '#fff', fontWeight: 700, fontSize: 17 }}>CM</Typography>
            </Box>
            <Box>
              <Typography sx={{ color: '#f1f5f9', fontWeight: 600, fontSize: 17, letterSpacing: '-0.02em', lineHeight: 1.2 }}>
                Components Manager
              </Typography>
              <Typography sx={{ color: '#4b6584', fontSize: 10.5, letterSpacing: '0.06em', fontFamily: '"JetBrains Mono", monospace' }}>
                {t('app.subtitle')}
              </Typography>
            </Box>
          </Box>

          <Box sx={{ flex: 1 }} />

          {/* Nav buttons */}
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>

            <Button size="medium" startIcon={<GridViewIcon sx={{ fontSize: 17 }} />}
              onClick={() => navigate('/')}
              sx={{ color: '#e2e8f0', fontSize: 13, fontWeight: 500, px: 2.5, py: 1.1, borderRadius: '10px',
                bgcolor: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.08)',
                backdropFilter: 'blur(4px)', textTransform: 'none',
                '&:hover': { bgcolor: 'rgba(255,255,255,0.1)', borderColor: 'rgba(255,255,255,0.15)' } }}>
              {t('nav.components')}
            </Button>

            {/* Componenti da completare (symbol/footprint mancanti) */}
            <Tooltip describeChild title={t('nav.pending_tooltip', { n: pendingCount })}>
              <Button size="medium"
                startIcon={
                  <Badge badgeContent={pendingCount} max={999}
                    sx={{ mr: pendingCount ? 0.8 : 0, '& .MuiBadge-badge': { bgcolor: '#f59e0b', color: '#1e293b', fontWeight: 700, fontSize: 10, minWidth: 18, height: 18 } }}>
                    <PendingActionsIcon sx={{ fontSize: 17 }} />
                  </Badge>
                }
                onClick={() => navigate('/pending')}
                sx={{ color: '#cbd5e1', fontSize: 13, fontWeight: 500, px: 2.5, py: 1.1, borderRadius: '10px',
                  bgcolor: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.1)',
                  backdropFilter: 'blur(4px)', textTransform: 'none',
                  '&:hover': { bgcolor: 'rgba(255,255,255,0.08)', borderColor: 'rgba(255,255,255,0.18)' } }}>
                {t('nav.pending')}
              </Button>
            </Tooltip>

            <Button size="medium" startIcon={<DescriptionIcon sx={{ fontSize: 17 }} />}
              onClick={(e) => setCsvAnchor(e.currentTarget)}
              sx={{ color: '#cbd5e1', fontSize: 13, fontWeight: 500, px: 2.5, py: 1.1, borderRadius: '10px',
                bgcolor: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.1)',
                backdropFilter: 'blur(4px)', textTransform: 'none',
                '&:hover': { bgcolor: 'rgba(255,255,255,0.08)', borderColor: 'rgba(255,255,255,0.18)' } }}>
              {t('nav.csv')}<Box component="span" sx={{ ml: 0.5, fontSize: 10, opacity: 0.5 }}>▾</Box>
            </Button>
            <Menu anchorEl={csvAnchor} open={Boolean(csvAnchor)} onClose={() => setCsvAnchor(null)}
              anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}
              sx={{ '& .MuiPaper-root': { borderRadius: '10px', mt: 0.5, minWidth: 260 } }}>
              <MenuItem onClick={() => { setCsvAnchor(null); onCsvTemplate() }}>
                <ListItemIcon><FileDownloadIcon fontSize="small" /></ListItemIcon>
                <ListItemText>{t('csv.download_template')}</ListItemText>
              </MenuItem>
              <MenuItem onClick={() => { setCsvAnchor(null); onCsvExport() }}>
                <ListItemIcon><DownloadIcon fontSize="small" /></ListItemIcon>
                <ListItemText>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    {exportLabel}
                    {activeCatPath && <Chip label={t('csv.filtered')} size="small" color="info" sx={{ height: 18, fontSize: 10 }} />}
                  </Box>
                </ListItemText>
              </MenuItem>
              {!isReadonly && <Divider />}
              {!isReadonly && (
                <MenuItem onClick={() => { setCsvAnchor(null); fileInputRef.current?.click() }}>
                  <ListItemIcon><UploadFileIcon fontSize="small" /></ListItemIcon>
                  <ListItemText>{t('csv.import')}</ListItemText>
                </MenuItem>
              )}
            </Menu>

            {/* KiCad */}
            <Button size="medium"
              startIcon={
                <Box component="svg" width="20" height="20" viewBox="0 0 24 24" fill="none" sx={{ flexShrink: 0 }}>
                  <rect x="2" y="2" width="20" height="20" rx="3" stroke="#1e293b" strokeWidth="1.5"/>
                  <circle cx="7" cy="7" r="2.2" fill="#1e293b"/><circle cx="17" cy="7" r="2.2" fill="#1e293b"/>
                  <circle cx="7" cy="17" r="2.2" fill="#1e293b"/><circle cx="17" cy="17" r="2.2" fill="#1e293b"/>
                  <line x1="7" y1="9.5" x2="7" y2="14.5" stroke="#1e293b" strokeWidth="1.5"/>
                  <line x1="9.5" y1="7" x2="14.5" y2="7" stroke="#1e293b" strokeWidth="1.5"/>
                  <line x1="9.5" y1="17" x2="14.5" y2="17" stroke="#1e293b" strokeWidth="1.5"/>
                  <line x1="17" y1="9.5" x2="17" y2="14.5" stroke="#1e293b" strokeWidth="1.5"/>
                </Box>
              }
              onClick={(e) => setKicadAnchor(e.currentTarget)}
              sx={{ color: '#1e293b', fontSize: 13, fontWeight: 700, px: 2.8, py: 1.1, borderRadius: '10px',
                background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)',
                boxShadow: '0 0 0 1px rgba(245,158,11,0.3), 0 2px 8px rgba(245,158,11,0.25)',
                textTransform: 'none', transition: 'all 0.2s',
                '&:hover': { background: 'linear-gradient(135deg, #fbbf24, #f59e0b)',
                  boxShadow: '0 0 0 2px rgba(245,158,11,0.4), 0 4px 12px rgba(245,158,11,0.35)', transform: 'translateY(-1px)' } }}>
              {"KiCad"}<Box component="span" sx={{ ml: 0.5, fontSize: 10, opacity: 0.6 }}>▾</Box>
            </Button>
            <Menu anchorEl={kicadAnchor} open={Boolean(kicadAnchor)} onClose={() => setKicadAnchor(null)}
              anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}
              sx={{ '& .MuiPaper-root': { borderRadius: '10px', mt: 0.5, minWidth: 240 } }}>
              {!isReadonly && (
                <MenuItem onClick={() => { setKicadAnchor(null); handleRegen() }} disabled={regenLoading}>
                  <ListItemIcon>{regenLoading ? <CircularProgress size={18} /> : <RefreshIcon fontSize="small" />}</ListItemIcon>
                  <ListItemText>{t('kicad.regen')}</ListItemText>
                </MenuItem>
              )}
              <MenuItem onClick={() => { setKicadAnchor(null); onDownloadDbl() }}>
                <ListItemIcon><DownloadIcon fontSize="small" /></ListItemIcon>
                <ListItemText>{t('kicad.download_dbl')}</ListItemText>
              </MenuItem>
              <MenuItem onClick={() => { setKicadAnchor(null); navigate('/kicad/settings') }}>
                <ListItemIcon><SettingsIcon fontSize="small" /></ListItemIcon>
                <ListItemText>{t('kicad.dbl_settings')}</ListItemText>
              </MenuItem>
            </Menu>

            {/* Language selector */}
            <LanguageSwitcher />

            {/* Separator */}
			<Box sx={{ width: '1px', height: 28, bgcolor: 'rgba(255,255,255,0.1)', flexShrink: 0 }} />

            {/* User menu */}
            <Box onClick={(e) => setUserAnchor(e.currentTarget)}
              sx={{ display: 'flex', alignItems: 'center', gap: 1, cursor: 'pointer', px: 1.5, py: 0.8,
                borderRadius: '10px', '&:hover': { bgcolor: 'rgba(255,255,255,0.06)' } }}>
              <PersonIcon sx={{ fontSize: 20, color: '#94a3b8' }} />
              <Box>
                <Typography sx={{ color: '#e2e8f0', fontSize: 12, fontWeight: 500, lineHeight: 1.2 }}>
                  {user?.full_name || user?.username}
                </Typography>
                <Chip label={roleCfg.label} size="small"
                  sx={{ height: 16, fontSize: 9, fontWeight: 600, bgcolor: roleCfg.bg, color: roleCfg.color }} />
              </Box>
            </Box>
            <Menu anchorEl={userAnchor} open={Boolean(userAnchor)} onClose={() => setUserAnchor(null)}
              anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}
              sx={{ '& .MuiPaper-root': { borderRadius: '10px', mt: 0.5, minWidth: 180 } }}>
              <MenuItem disabled sx={{ opacity: 1 }}>
                <Box>
                  <Typography sx={{ fontSize: 13, fontWeight: 600 }}>{user?.full_name || user?.username}</Typography>
                  <Typography sx={{ fontSize: 11, color: '#94a3b8' }}>@{user?.username}</Typography>
                </Box>
              </MenuItem>
              <Divider />
              {user?.role === 'admin' && (
                <MenuItem onClick={() => { setUserAnchor(null); navigate('/users') }}>
                  <ListItemIcon><ManageAccountsIcon fontSize="small" color="info" /></ListItemIcon>
                  <ListItemText>{t('user.manage')}</ListItemText>
                </MenuItem>
              )}
              <MenuItem onClick={() => { setUserAnchor(null); onLogout() }}>
                <ListItemIcon><LogoutIcon fontSize="small" color="error" /></ListItemIcon>
                <ListItemText sx={{ '& .MuiTypography-root': { color: '#dc2626', fontWeight: 500 } }}>{t('user.logout')}</ListItemText>
              </MenuItem>
            </Menu>
          </Box>
        </Toolbar>

        <Box sx={{ height: 3, background: 'linear-gradient(90deg, transparent, #059669 15%, #10b981 25%, #f59e0b 50%, #10b981 75%, #059669 85%, transparent)', opacity: 0.5 }} />
      </AppBar>

      <input ref={fileInputRef} type="file" accept=".csv" hidden onChange={handleFileSelect} />
    </>
  )
}
