import { useState, useEffect, useCallback, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Card, CardContent, Typography, Table, TableHead, TableRow, TableCell, TableBody,
  TableContainer, Chip, Box, IconButton, Tooltip, CircularProgress, Alert,
  ToggleButtonGroup, ToggleButton, Autocomplete, TextField,
} from '@mui/material'
import EditIcon from '@mui/icons-material/Edit'
import SaveIcon from '@mui/icons-material/Save'
import CloseIcon from '@mui/icons-material/Close'
import RefreshIcon from '@mui/icons-material/Refresh'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import { api } from '../api'
import { useT } from '../i18n'
import { TBD_LABEL } from '../constants'

// "Library:Name" with non-empty library and name
const isValidRef = (v) => {
  const i = v.indexOf(':')
  return i > 0 && v.slice(i + 1).trim() !== ''
}

function TbdChip() {
  return (
    <Chip label={TBD_LABEL} size="small"
      sx={{ fontFamily: 'monospace', fontSize: 10, fontWeight: 600, bgcolor: '#fffbeb', color: '#b45309',
        border: '1px solid #fcd34d' }} />
  )
}

function RefCell({ value, editing, draft, options, onChange, placeholder, width = 240 }) {
  if (value) {
    return <Typography sx={{ fontFamily: 'monospace', fontSize: 11, color: '#64748b' }}>{value}</Typography>
  }
  if (!editing) return <TbdChip />
  return (
    <Autocomplete freeSolo size="small" options={options} inputValue={draft}
      onInputChange={(_, v) => onChange(v)}
      renderInput={(params) => (
        <TextField {...params} placeholder={placeholder}
          error={draft.trim() !== '' && !isValidRef(draft.trim())}
          sx={{ minWidth: width, '& input': { fontFamily: 'monospace', fontSize: 12 } }} />
      )} />
  )
}

export default function PendingPage({ showToast, user, onPendingChanged }) {
  const t = useT()
  const navigate = useNavigate()
  const isReadonly = user?.role === 'readonly'

  const [missing, setMissing] = useState('any')
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [editingId, setEditingId] = useState(null)
  const [draft, setDraft] = useState({ symbol: '', footprint: '' })
  const [saving, setSaving] = useState(false)
  const [suggestions, setSuggestions] = useState({})   // category_id -> { symbol: [], footprint: [] }
  const loadingCats = useRef(new Set())

  const load = useCallback(async () => {
    setLoading(true)
    try { setRows(await api.getPendingComponents(missing)) }
    catch (e) { showToast?.(e.message, 'error') }
    setLoading(false)
  }, [missing, showToast])

  useEffect(() => { load() }, [load])

  // Symbol/footprint suggestions from the values already used in the same category
  const ensureSuggestions = async (categoryId) => {
    if (suggestions[categoryId] || loadingCats.current.has(categoryId)) return
    loadingCats.current.add(categoryId)
    try {
      const s = await api.getCategorySuggestions(categoryId)
      setSuggestions(prev => ({ ...prev, [categoryId]: { symbol: s.symbol || [], footprint: s.footprint || [] } }))
    } catch { /* the suggestions are optional */ }
    loadingCats.current.delete(categoryId)
  }

  const startEdit = (row) => {
    setEditingId(row.id)
    setDraft({ symbol: '', footprint: '' })
    ensureSuggestions(row.category_id)
  }

  const cancelEdit = () => { setEditingId(null); setDraft({ symbol: '', footprint: '' }) }

  const save = async (row) => {
    const payload = {}
    for (const kind of ['symbol', 'footprint']) {
      const v = draft[kind].trim()
      if (!row[kind] && v) {
        if (!isValidRef(v)) { showToast?.(t('pending.invalid_format', { field: kind }), 'error'); return }
        payload[kind] = v
      }
    }
    if (!Object.keys(payload).length) { showToast?.(t('pending.nothing_to_save'), 'error'); return }

    setSaving(true)
    try {
      const res = await api.setKicadRefs(row.id, payload)
      const complete = res.symbol && res.footprint
      showToast?.(complete ? t('pending.completed') : t('pending.saved'))
      cancelEdit()
      await load()
      onPendingChanged?.()
    } catch (e) { showToast?.(e.message, 'error') }
    setSaving(false)
  }

  return (
    <Box sx={{ height: 'calc(100vh - 80px)' }}>
      <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <CardContent sx={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', pb: '8px !important' }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2, flexWrap: 'wrap', gap: 1 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <Typography variant="h6" fontWeight={600}>{t('pending.title')}</Typography>
              {!loading && (
                <Chip label={t(rows.length === 1 ? 'pending.count_one' : 'pending.count', { n: rows.length })} size="small"
                  sx={{ bgcolor: rows.length ? '#fffbeb' : '#ecfdf5', color: rows.length ? '#b45309' : '#059669', fontWeight: 600 }} />
              )}
              {loading && <CircularProgress size={18} />}
            </Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <ToggleButtonGroup size="small" exclusive value={missing}
                onChange={(_, v) => { if (v) { cancelEdit(); setMissing(v) } }}>
                <ToggleButton value="any" sx={{ textTransform: 'none', px: 1.5 }}>{t('pending.filter_any')}</ToggleButton>
                <ToggleButton value="symbol" sx={{ textTransform: 'none', px: 1.5 }}>{t('pending.filter_symbol')}</ToggleButton>
                <ToggleButton value="footprint" sx={{ textTransform: 'none', px: 1.5 }}>{t('pending.filter_footprint')}</ToggleButton>
              </ToggleButtonGroup>
              <Tooltip title={t('pending.refresh')}>
                <IconButton onClick={load} size="small" aria-label={t('pending.refresh')}><RefreshIcon fontSize="small" /></IconButton>
              </Tooltip>
            </Box>
          </Box>

          <Alert severity="info" sx={{ mb: 2, py: 0.5, fontSize: 13 }}>{t('pending.info')}</Alert>

          <TableContainer sx={{ flex: 1, overflow: 'auto' }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell sx={{ bgcolor: '#f8fafc', minWidth: 60 }}>ID</TableCell>
                  <TableCell sx={{ bgcolor: '#f8fafc', minWidth: 180 }}>{t('col.category')}</TableCell>
                  <TableCell sx={{ bgcolor: '#f8fafc', minWidth: 220 }}>{t('col.description')}</TableCell>
                  <TableCell sx={{ bgcolor: '#f8fafc', minWidth: 140 }}>MPN</TableCell>
                  <TableCell sx={{ bgcolor: '#f8fafc', minWidth: 130 }}>{t('col.manufacturer')}</TableCell>
                  <TableCell sx={{ bgcolor: '#f8fafc', minWidth: 200 }}>Symbol</TableCell>
                  <TableCell sx={{ bgcolor: '#f8fafc', minWidth: 220 }}>Footprint</TableCell>
                  {!isReadonly && <TableCell sx={{ bgcolor: '#f8fafc', width: 90 }} />}
                </TableRow>
              </TableHead>
              <TableBody>
                {rows.map(r => {
                  const editing = editingId === r.id
                  const sugg = suggestions[r.category_id] || { symbol: [], footprint: [] }
                  return (
                    <TableRow key={r.id} hover sx={{ bgcolor: editing ? '#f8fafc' : undefined }}>
                      <TableCell sx={{ color: '#94a3b8', fontFamily: 'monospace', fontSize: 12 }}>{r.id}</TableCell>
                      <TableCell><Chip label={r.category_path} size="small" variant="outlined" sx={{ fontSize: 11 }} /></TableCell>
                      <TableCell>
                        <Typography onClick={() => navigate(`/components/${r.id}`)}
                          sx={{ fontWeight: 600, fontSize: 13, cursor: 'pointer', '&:hover': { color: '#2563eb', textDecoration: 'underline' } }}>
                          {r.description}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ fontFamily: 'monospace', fontSize: 12 }}>{r.mpn || '—'}</TableCell>
                      <TableCell sx={{ color: '#64748b' }}>{r.manufacturer || '—'}</TableCell>
                      <TableCell>
                        <RefCell value={r.symbol} editing={editing} draft={draft.symbol} options={sugg.symbol}
                          placeholder="Device:R" onChange={v => setDraft(d => ({ ...d, symbol: v }))} />
                      </TableCell>
                      <TableCell>
                        <RefCell value={r.footprint} editing={editing} draft={draft.footprint} options={sugg.footprint}
                          width={320} placeholder="Resistor_SMD:R_0603_1608Metric" onChange={v => setDraft(d => ({ ...d, footprint: v }))} />
                      </TableCell>
                      {!isReadonly && (
                        <TableCell sx={{ whiteSpace: 'nowrap' }}>
                          {editing ? (
                            <>
                              <Tooltip title={t('common.save')}>
                                <span>
                                  <IconButton size="small" color="secondary" disabled={saving} onClick={() => save(r)} aria-label={t('common.save')}>
                                    {saving ? <CircularProgress size={16} /> : <SaveIcon fontSize="small" />}
                                  </IconButton>
                                </span>
                              </Tooltip>
                              <Tooltip title={t('common.cancel')}>
                                <IconButton size="small" disabled={saving} onClick={cancelEdit} aria-label={t('common.cancel')}><CloseIcon fontSize="small" /></IconButton>
                              </Tooltip>
                            </>
                          ) : (
                            <Tooltip title={t('pending.complete')}>
                              <IconButton size="small" color="info" onClick={() => startEdit(r)} disabled={editingId !== null} aria-label={t('pending.complete')}>
                                <EditIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          )}
                        </TableCell>
                      )}
                    </TableRow>
                  )
                })}
                {!loading && !rows.length && (
                  <TableRow>
                    <TableCell colSpan={isReadonly ? 7 : 8} sx={{ textAlign: 'center', py: 6, color: '#64748b' }}>
                      <CheckCircleIcon sx={{ color: '#059669', fontSize: 32, display: 'block', mx: 'auto', mb: 1 }} />
                      {t('pending.empty')}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>
    </Box>
  )
}
