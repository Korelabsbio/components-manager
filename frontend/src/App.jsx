import { useState, useEffect, useCallback } from 'react'
import { Routes, Route, useNavigate, useLocation } from 'react-router-dom'
import {
  Box, Snackbar, Alert, Dialog, DialogTitle, DialogContent,
  DialogActions, Button, Typography, List, ListItem, ListItemIcon, ListItemText,
  RadioGroup, FormControlLabel, Radio, Divider, Chip, CircularProgress,
  Table, TableHead, TableRow, TableCell, TableBody, TableContainer,
  Checkbox, Tooltip,
} from '@mui/material'
import ErrorIcon from '@mui/icons-material/Error'
import UploadFileIcon from '@mui/icons-material/UploadFile'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import WarningIcon from '@mui/icons-material/Warning'
import InfoIcon from '@mui/icons-material/Info'
import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import KicadSettingsPage from './pages/KicadSettingsPage'
import Navbar from './components/Navbar'
import ListPage from './pages/ListPage'
import DetailPage from './pages/DetailPage'
import NewPage from './pages/NewPage'
import EditPage from './pages/EditPage'
import LoginPage from './pages/LoginPage'
import UsersPage from './pages/UsersPage'
import PendingPage from './pages/PendingPage'
import { api } from './api'
import { useT } from './i18n'

const STATUS_CONFIG = {
  new:    { label: 'Nuovo',      color: '#059669', bg: '#ecfdf5', icon: <CheckCircleIcon sx={{ fontSize: 16, color: '#059669' }} /> },
  update: { label: 'Aggiornare', color: '#2563eb', bg: '#eff6ff', icon: <InfoIcon sx={{ fontSize: 16, color: '#2563eb' }} /> },
  skip:   { label: 'Saltare',    color: '#f59e0b', bg: '#fffbeb', icon: <WarningIcon sx={{ fontSize: 16, color: '#f59e0b' }} /> },
  error:  { label: 'Errore',     color: '#dc2626', bg: '#fef2f2', icon: <ErrorIcon sx={{ fontSize: 16, color: '#dc2626' }} /> },
}

export default function App() {
  const navigate = useNavigate()
  const location = useLocation()
  const t = useT()
  const [toast, setToast] = useState({ open: false, msg: '', severity: 'success' })
  const [listKey, setListKey] = useState(0)

  // Auth
  const [user, setUser] = useState(api.getUser())
  const [authChecked, setAuthChecked] = useState(false)

  // Category filter shared
  const [activeCatId, setActiveCatId] = useState(null)
  const [activeCatPath, setActiveCatPath] = useState('')

  // Import flow
  const [importStep, setImportStep] = useState('idle')
  const [importMode, setImportMode] = useState('skip')
  const [pendingFile, setPendingFile] = useState(null)
  const [previewing, setPreviewing] = useState(false)
  const [importing, setImporting] = useState(false)
  const [previewData, setPreviewData] = useState(null)
  const [selectedRows, setSelectedRows] = useState({})
  const [importResult, setImportResult] = useState(null)

  // Componenti senza symbol/footprint (badge nella navbar)
  const [pendingCount, setPendingCount] = useState(0)
  const refreshPending = useCallback(() => {
    if (!api.isLoggedIn()) return
    api.getPendingCount().then(c => setPendingCount(c.any)).catch(() => {})
  }, [])
  useEffect(() => { if (user) refreshPending() }, [user, location.pathname, refreshPending])

  // Check token validity on mount
  useEffect(() => {
    if (api.isLoggedIn()) {
      api.getMe()
        .then(u => { setUser(u); api.setUser(u) })
        .catch(() => { api.clearToken(); setUser(null) })
        .finally(() => setAuthChecked(true))
    } else {
      setAuthChecked(true)
    }
  }, [])

  const showToast = (msg, severity = 'success') => setToast({ open: true, msg, severity })

  const handleLogin = (u) => { setUser(u) }
  const handleLogout = () => { api.clearToken(); setUser(null); navigate('/') }

  const isReadonly = user?.role === 'readonly'

  // If not authenticated, show login
  if (!authChecked) {
    return (
      <Box sx={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <CircularProgress />
      </Box>
    )
  }

  if (!user) {
    return <LoginPage onLogin={handleLogin} />
  }

  // ── Handlers ──
  const handleRegen = async () => {
    try { const res = await api.regenerateKicad(); showToast(res.message) }
    catch (e) { showToast(e.message, 'error') }
  }
  const handleDownloadDbl = async () => {
    try { await api.downloadKicadDbl(); showToast(t('toast.dbl_downloaded')) }
    catch (e) { showToast(e.message, 'error') }
  }
  const handleCsvTemplate = async () => {
    try { await api.downloadCsvTemplate(); showToast(t('toast.csv_template_downloaded')) }
    catch (e) { showToast(e.message, 'error') }
  }
  const handleCsvExport = async () => {
    try {
      await api.exportCsv(activeCatId)
      showToast(activeCatPath ? t('toast.csv_export_done_cat', { path: activeCatPath }) : t('toast.csv_export_done_all'))
    } catch (e) { showToast(e.message, 'error') }
  }
  const handleCategoryChange = (catId, catPath) => { setActiveCatId(catId); setActiveCatPath(catPath) }

  // ── Import flow ──
  const handleCsvFileSelected = (file) => {
    if (isReadonly) { showToast(t('common.readonly_access'), 'error'); return }
    setPendingFile(file); setImportMode('skip'); setImportStep('mode')
  }
  const handlePreview = async () => {
    if (!pendingFile) return
    setPreviewing(true)
    try {
      const data = await api.previewCsv(pendingFile, importMode)
      setPreviewData(data)
      const sel = {}
      data.rows.forEach(r => { if (r.status === 'new' || r.status === 'update') sel[r.line] = true })
      setSelectedRows(sel)
      setImportStep('preview')
    } catch (e) { showToast(e.message, 'error') }
    setPreviewing(false)
  }
  const handleConfirmImport = async () => {
    if (!pendingFile) return
    setImporting(true)
    try {
      const lines = Object.entries(selectedRows).filter(([, v]) => v).map(([k]) => parseInt(k))
      const result = await api.importCsv(pendingFile, importMode, lines)
      setImportResult(result)
      setImportStep('result')
      if (result.created > 0 || result.updated > 0) setListKey(k => k + 1)
    } catch (e) { showToast(e.message, 'error') }
    setImporting(false)
  }
  const handleCloseImport = () => {
    setImportStep('idle'); setPendingFile(null); setPreviewData(null); setSelectedRows({}); setImportResult(null)
    if (importResult?.created > 0 || importResult?.updated > 0) navigate('/')
  }
  const toggleRow = (line) => setSelectedRows(prev => ({ ...prev, [line]: !prev[line] }))
  const toggleAll = () => {
    if (!previewData) return
    const importable = previewData.rows.filter(r => r.status === 'new' || r.status === 'update')
    const allSel = importable.every(r => selectedRows[r.line])
    const sel = { ...selectedRows }
    importable.forEach(r => { sel[r.line] = !allSel })
    setSelectedRows(sel)
  }
  const selectedCount = Object.values(selectedRows).filter(Boolean).length
  const importableCount = previewData?.rows.filter(r => r.status === 'new' || r.status === 'update').length || 0

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
      <Navbar onRegen={handleRegen} onDownloadDbl={handleDownloadDbl}
        onCsvTemplate={handleCsvTemplate} onCsvExport={handleCsvExport} onCsvImport={handleCsvFileSelected}
        activeCatPath={location.pathname === '/' ? activeCatPath : ''}
        user={user} onLogout={handleLogout} pendingCount={pendingCount} />
      <Box sx={{ px: 3, py: 3 }}>
        <Routes>
          <Route path="/" element={<ListPage key={listKey} showToast={showToast} onCategoryChange={handleCategoryChange} user={user} />} />
          <Route path="/components/:id" element={<DetailPage showToast={showToast} user={user} />} />
          <Route path="/components/new" element={
            isReadonly ? <Box sx={{ textAlign: 'center', py: 8, color: '#94a3b8' }}>{t('common.readonly_access')}</Box>
              : <NewPage showToast={showToast} />
          } />
          <Route path="/components/:id/edit" element={
            isReadonly ? <Box sx={{ textAlign: 'center', py: 8, color: '#94a3b8' }}>{t('common.readonly_access')}</Box>
              : <EditPage showToast={showToast} />
          } />
          <Route path="/kicad/settings" element={<KicadSettingsPage showToast={showToast} user={user} />} />
          <Route path="/pending" element={<PendingPage showToast={showToast} user={user} onPendingChanged={refreshPending} />} />
          <Route path="/users" element={
            user?.role === 'admin'
              ? <UsersPage showToast={showToast} currentUser={user} />
              : <Box sx={{ textAlign: 'center', py: 8, color: '#94a3b8' }}>{t('common.admin_only')}</Box>
          } />
        </Routes>
      </Box>

      <Snackbar open={toast.open} autoHideDuration={3000} onClose={() => setToast(t => ({ ...t, open: false }))}
        anchorOrigin={{ vertical: 'top', horizontal: 'right' }}>
        <Alert severity={toast.severity} variant="filled" onClose={() => setToast(t => ({ ...t, open: false }))}>{toast.msg}</Alert>
      </Snackbar>

      {/* STEP 1: Mode */}
      <Dialog open={importStep === 'mode'} onClose={handleCloseImport} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <UploadFileIcon color="info" />{t('import.title')}
        </DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{t('import.file')} <strong>{pendingFile?.name}</strong></Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {t('import.dup_intro')}
          </Typography>
          <RadioGroup value={importMode} onChange={(e) => setImportMode(e.target.value)}>
            <FormControlLabel value="skip" control={<Radio />}
              label={<Box><Typography variant="body2" fontWeight={600}>{t('import.skip_title')}</Typography>
                <Typography variant="caption" color="text.secondary">{t('import.skip_desc')}</Typography></Box>}
              sx={{ mb: 1.5, alignItems: 'flex-start', '& .MuiRadio-root': { pt: 0.5 } }} />
            <FormControlLabel value="overwrite" control={<Radio />}
              label={<Box><Typography variant="body2" fontWeight={600}>{t('import.overwrite_title')}</Typography>
                <Typography variant="caption" color="text.secondary">{t('import.overwrite_desc')}</Typography></Box>}
              sx={{ alignItems: 'flex-start', '& .MuiRadio-root': { pt: 0.5 } }} />
          </RadioGroup>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseImport}>{t('common.cancel')}</Button>
          <Button onClick={handlePreview} variant="contained" color="info"
            disabled={previewing} endIcon={previewing ? <CircularProgress size={16} color="inherit" /> : <ArrowForwardIcon />}>
            {t('import.preview')}
          </Button>
        </DialogActions>
      </Dialog>

      {/* STEP 2: Preview */}
      <Dialog open={importStep === 'preview'} onClose={handleCloseImport} maxWidth="lg" fullWidth
        PaperProps={{ sx: { height: '85vh' } }}>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', pb: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <UploadFileIcon color="info" /><span>{t('import.preview_title', { name: pendingFile?.name || '' })}</span>
          </Box>
          <Box sx={{ display: 'flex', gap: 1 }}>
            {previewData && Object.entries({
              new: previewData.summary.new, update: previewData.summary.update,
              skip: previewData.summary.skip, error: previewData.summary.error,
            }).map(([status, count]) => count > 0 && (
              <Chip key={status} size="small" icon={STATUS_CONFIG[status].icon} label={`${count} ${t('status.' + status)}`}
                sx={{ bgcolor: STATUS_CONFIG[status].bg, color: STATUS_CONFIG[status].color, fontWeight: 600, fontSize: 12 }} />
            ))}
          </Box>
        </DialogTitle>
        <DialogContent sx={{ px: 2, pb: 1, display: 'flex', flexDirection: 'column' }}>
          <Typography variant="caption" color="text.secondary" sx={{ mb: 1 }}>
            {t('import.mode_label')} <strong>{importMode === 'skip' ? t('import.mode_skip') : t('import.mode_overwrite')}</strong> — {t('import.selected_of', { sel: selectedCount, tot: importableCount })}
          </Typography>
          <TableContainer sx={{ flex: 1, overflow: 'auto', border: '1px solid #e2e8f0', borderRadius: 1 }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell padding="checkbox" sx={{ bgcolor: '#f8fafc' }}>
                    <Checkbox size="small" checked={importableCount > 0 && selectedCount === importableCount}
                      indeterminate={selectedCount > 0 && selectedCount < importableCount} onChange={toggleAll} />
                  </TableCell>
                  <TableCell sx={{ bgcolor: '#f8fafc', minWidth: 50 }}>{t('col.row')}</TableCell>
                  <TableCell sx={{ bgcolor: '#f8fafc', minWidth: 80 }}>{t('col.status')}</TableCell>
                  <TableCell sx={{ bgcolor: '#f8fafc', minWidth: 180 }}>{t('col.category')}</TableCell>
                  <TableCell sx={{ bgcolor: '#f8fafc', minWidth: 220 }}>{t('col.description')}</TableCell>
                  <TableCell sx={{ bgcolor: '#f8fafc', minWidth: 140 }}>{t('col.mpn')}</TableCell>
                  <TableCell sx={{ bgcolor: '#f8fafc', minWidth: 120 }}>{t('col.manufacturer')}</TableCell>
                  <TableCell sx={{ bgcolor: '#f8fafc', minWidth: 80 }}>{t('col.value')}</TableCell>
                  <TableCell sx={{ bgcolor: '#f8fafc', minWidth: 200 }}>{t('col.notes')}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {previewData?.rows.map(row => {
                  const sc = STATUS_CONFIG[row.status]
                  const isImportable = row.status === 'new' || row.status === 'update'
                  const isSelected = !!selectedRows[row.line]
                  return (
                    <TableRow key={row.line} sx={{ bgcolor: isSelected ? sc.bg : 'transparent', opacity: isImportable ? 1 : 0.55 }}>
                      <TableCell padding="checkbox"><Checkbox size="small" checked={isSelected} disabled={!isImportable} onChange={() => toggleRow(row.line)} /></TableCell>
                      <TableCell sx={{ fontFamily: 'monospace', fontSize: 12, color: '#94a3b8' }}>{row.line}</TableCell>
                      <TableCell><Chip size="small" icon={sc.icon} label={t('status.' + row.status)} sx={{ bgcolor: sc.bg, color: sc.color, fontWeight: 600, fontSize: 11, height: 24 }} /></TableCell>
                      <TableCell sx={{ fontSize: 12 }}>{row.data?.category_path || '—'}</TableCell>
                      <TableCell sx={{ fontSize: 12, fontWeight: 500 }}>{row.data?.description || '—'}</TableCell>
                      <TableCell sx={{ fontFamily: 'monospace', fontSize: 11 }}>{row.data?.mpn || '—'}</TableCell>
                      <TableCell sx={{ fontSize: 12 }}>{row.data?.manufacturer || '—'}</TableCell>
                      <TableCell sx={{ fontSize: 12, color: '#059669', fontWeight: 500 }}>{row.data?.kicad_symbol_value || '—'}</TableCell>
                      <TableCell sx={{ fontSize: 11, color: '#64748b' }}>{row.reason}</TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </TableContainer>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 1.5 }}>
          <Button onClick={() => setImportStep('mode')} startIcon={<ArrowBackIcon />}>{t('common.back')}</Button>
          <Box sx={{ flex: 1 }} />
          <Button onClick={handleCloseImport}>{t('common.cancel')}</Button>
          <Button onClick={handleConfirmImport} variant="contained" color="secondary"
            disabled={importing || selectedCount === 0} sx={{ color: '#fff' }}
            startIcon={importing ? <CircularProgress size={16} color="inherit" /> : null}>
            {importing ? t('import.importing') : t('import.import_n', { n: selectedCount })}
          </Button>
        </DialogActions>
      </Dialog>

      {/* STEP 3: Result */}
      <Dialog open={importStep === 'result'} onClose={handleCloseImport} maxWidth="sm" fullWidth>
        <DialogTitle>{t('import.result_title')}</DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', gap: 3, mb: 2 }}>
            <Box sx={{ textAlign: 'center', flex: 1 }}>
              <Typography variant="h4" color="secondary" fontWeight={700}>{importResult?.created || 0}</Typography>
              <Typography variant="body2" color="text.secondary">{t('import.created')}</Typography>
            </Box>
            <Box sx={{ textAlign: 'center', flex: 1 }}>
              <Typography variant="h4" color="info.main" fontWeight={700}>{importResult?.updated || 0}</Typography>
              <Typography variant="body2" color="text.secondary">{t('import.updated')}</Typography>
            </Box>
            <Box sx={{ textAlign: 'center', flex: 1 }}>
              <Typography variant="h4" color="warning.main" fontWeight={700}>{importResult?.skipped || 0}</Typography>
              <Typography variant="body2" color="text.secondary">{t('import.skipped')}</Typography>
            </Box>
          </Box>
          {importResult?.errors?.length > 0 && (
            <><Divider sx={{ my: 1.5 }} />
            <Typography variant="subtitle2" color="error" sx={{ mb: 1 }}>{t('import.errors')}</Typography>
            <List dense sx={{ maxHeight: 200, overflow: 'auto', bgcolor: '#fef2f2', borderRadius: 1 }}>
              {importResult.errors.map((err, i) => (
                <ListItem key={i}><ListItemIcon sx={{ minWidth: 28 }}><ErrorIcon color="error" sx={{ fontSize: 16 }} /></ListItemIcon>
                  <ListItemText primary={err} primaryTypographyProps={{ fontSize: 12 }} /></ListItem>
              ))}
            </List></>
          )}
          {(importResult?.created > 0 || importResult?.updated > 0) && !importResult?.errors?.length && (
            <Alert severity="success" sx={{ mt: 1 }}>{importResult?.message}</Alert>
          )}
        </DialogContent>
        <DialogActions><Button onClick={handleCloseImport} variant="contained">{t('common.close')}</Button></DialogActions>
      </Dialog>
    </Box>
  )
}
