import { useState, useEffect, useCallback } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  Card, CardContent, Typography, Button, Box, Tabs, Tab, TextField,
  Table, TableHead, TableRow, TableCell, TableBody, Divider,
  Breadcrumbs, Link, Chip, CircularProgress, IconButton, Tooltip,
  Autocomplete, Dialog, DialogTitle, DialogContent, DialogContentText, DialogActions,
  Select, MenuItem, FormControl,
} from '@mui/material'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import SaveIcon from '@mui/icons-material/Save'
import DeleteIcon from '@mui/icons-material/Delete'
import EditIcon from '@mui/icons-material/Edit'
import AddIcon from '@mui/icons-material/Add'
import StarIcon from '@mui/icons-material/Star'
import StarBorderIcon from '@mui/icons-material/StarBorder'
import CloseIcon from '@mui/icons-material/Close'
import CheckIcon from '@mui/icons-material/Check'
import { api } from '../api'
import { useT } from '../i18n'

function TabPanel({ children, value, index }) {
  return value === index ? <Box sx={{ pt: 3 }}>{children}</Box> : null
}

function InfoBar({ children }) {
  return (
    <Box sx={{ bgcolor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 2, px: 2, py: 1.5, mb: 3, display: 'flex', alignItems: 'center', gap: 1.5, fontSize: 13, flexWrap: 'wrap' }}>
      {children}
    </Box>
  )
}

function Section({ label }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, pt: 1, pb: 1.5, mb: 2 }}>
      <Typography sx={{ fontSize: 11, color: '#94a3b8', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', whiteSpace: 'nowrap' }}>{label}</Typography>
      <Divider sx={{ flex: 1 }} />
    </Box>
  )
}

function ConfirmDialog({ open, title, message, onConfirm, onCancel }) {
  const t = useT()
  return (
    <Dialog open={open} onClose={onCancel}>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent><DialogContentText>{message}</DialogContentText></DialogContent>
      <DialogActions>
        <Button onClick={onCancel}>{t('common.cancel')}</Button>
        <Button onClick={onConfirm} color="error" variant="contained">{t('common.delete')}</Button>
      </DialogActions>
    </Dialog>
  )
}

export default function EditPage({ showToast }) {
  const { id } = useParams()
  const navigate = useNavigate()
  const t = useT()
  const [tab, setTab] = useState(0)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const [comp, setComp] = useState(null)
  const [form, setForm] = useState({})
  const [manufacturers, setManufacturers] = useState([])

  // Delete dialogs
  const [deleteDialog, setDeleteDialog] = useState(false)
  const [deleteMpnDialog, setDeleteMpnDialog] = useState(null) // mpn id
  const [deleteSuppDialog, setDeleteSuppDialog] = useState(null) // supplier part id

  // Fields
  const [fields, setFields] = useState([])
  const [kicadValue, setKicadValue] = useState('')
  const [newFieldName, setNewFieldName] = useState('')
  const [newFieldValue, setNewFieldValue] = useState('')

  // MPN
  const [mpns, setMpns] = useState([])
  const [editingMpn, setEditingMpn] = useState(null)
  const [mpnForm, setMpnForm] = useState({})
  const [addingMpn, setAddingMpn] = useState(false)
  const [newMpn, setNewMpn] = useState({ manufacturer: '', mpn_code: '', datasheet: '' })

  // Suppliers
  const [suppliers, setSuppliers] = useState([])
  const [editingSupp, setEditingSupp] = useState(null)
  const [suppForm, setSuppForm] = useState({})
  const [addingSupp, setAddingSupp] = useState(false)
  const [newSupp, setNewSupp] = useState({ mpn_id: '', supplier_name: '', supplier_code: '', price: '', stock: '', currency: 'EUR' })
  const [currencies, setCurrencies] = useState([])

  const loadAll = useCallback(async () => {
    setLoading(true)
    try {
      const [compData, mfrs, currs] = await Promise.all([
        api.getComponent(id),
        api.getManufacturers(),
        api.getCurrencies(),
      ])
      setComp(compData)
      setManufacturers(mfrs)
      setCurrencies(currs)

      const prefMpn = compData.mpns?.find(m => m.preferred)
      setForm({
        description: compData.description || '',
        description_long: compData.description_long || '',
        keywords: compData.keywords || '',
        manufacturer: prefMpn?.manufacturer_name || '',
        mpn: prefMpn?.mpn_code || '',
        datasheet: prefMpn?.datasheet || '',
        symbol: compData.symbol || '',
        footprint: compData.footprint || '',
      })

      const kv = compData.fields?.find(f => f.field_name === 'Kicad_symbol_value')
      setKicadValue(kv?.field_value || '')
      setFields(compData.fields?.filter(f => f.field_name !== 'Kicad_symbol_value')?.map(f => ({ ...f })) || [])
      setMpns(compData.mpns || [])
      setSuppliers(compData.suppliers || [])
    } catch (e) {
      showToast(e.message, 'error')
      navigate('/')
    }
    setLoading(false)
  }, [id])

  useEffect(() => { loadAll() }, [loadAll])

  // ── Tab 0: Component ──
  const handleSaveComponent = async () => {
    if (!form.description.trim()) { showToast(t('edit.err_description_required'), 'error'); return }
    if (!form.manufacturer.trim() || !form.mpn.trim()) { showToast(t('edit.err_mpn_required'), 'error'); return }
    setSaving(true)
    try {
      await api.updateComponent(id, form)
      showToast(t('edit.toast_comp_updated'))
      await loadAll()
    } catch (e) { showToast(e.message, 'error') }
    setSaving(false)
  }

  const handleDelete = async () => {
    try {
      await api.deleteComponent(id)
      showToast(t('edit.toast_comp_deleted'))
      navigate('/')
    } catch (e) { showToast(e.message, 'error') }
    setDeleteDialog(false)
  }

  // ── Tab 1: Fields ──
  const handleSaveFields = async () => {
    setSaving(true)
    try {
      const allFields = [
        { field_name: 'Kicad_symbol_value', field_value: kicadValue },
        ...fields.filter(f => f.field_name.trim() && f.field_value.trim()),
      ]
      await api.saveFields(id, allFields)
      showToast(t('edit.toast_fields_updated'))
      await loadAll()
    } catch (e) { showToast(e.message, 'error') }
    setSaving(false)
  }

  const addField = () => {
    if (!newFieldName.trim()) return
    setFields(prev => [...prev, { field_name: newFieldName, field_value: newFieldValue }])
    setNewFieldName('')
    setNewFieldValue('')
  }
  const removeField = (idx) => setFields(prev => prev.filter((_, i) => i !== idx))
  const updateField = (idx, key, val) => setFields(prev => prev.map((f, i) => i === idx ? { ...f, [key]: val } : f))

  // ── Tab 2: MPN ──
  const handleAddMpn = async () => {
    if (!newMpn.manufacturer.trim() || !newMpn.mpn_code.trim()) { showToast(t('edit.err_mpn_required'), 'error'); return }
    try {
      await api.addMpn(id, newMpn)
      showToast(t('edit.toast_mpn_added'))
      setAddingMpn(false)
      setNewMpn({ manufacturer: '', mpn_code: '', datasheet: '' })
      await loadAll()
    } catch (e) { showToast(e.message, 'error') }
  }
  const handleUpdateMpn = async (mpnId) => {
    try { await api.updateMpn(mpnId, mpnForm); showToast(t('edit.toast_mpn_updated')); setEditingMpn(null); await loadAll() }
    catch (e) { showToast(e.message, 'error') }
  }
  const handleDeleteMpn = async () => {
    if (!deleteMpnDialog) return
    try { await api.deleteMpn(deleteMpnDialog); showToast(t('edit.toast_mpn_deleted')); await loadAll() }
    catch (e) { showToast(e.message, 'error') }
    setDeleteMpnDialog(null)
  }
  const handleSetPreferred = async (mpnId) => {
    try { await api.setPreferred(id, mpnId); showToast(t('edit.toast_preferred_updated')); await loadAll() }
    catch (e) { showToast(e.message, 'error') }
  }

  // ── Tab 2: Suppliers ──
  const handleAddSupp = async () => {
    if (!newSupp.supplier_name.trim() || !newSupp.mpn_id) { showToast(t('edit.err_supp_required'), 'error'); return }
    try {
      await api.addSupplierPart({ ...newSupp, price: newSupp.price ? parseFloat(newSupp.price) : null, stock: newSupp.stock ? parseInt(newSupp.stock) : null })
      showToast(t('edit.toast_supp_added'))
      setAddingSupp(false)
      setNewSupp({ mpn_id: '', supplier_name: '', supplier_code: '', price: '', stock: '', currency: 'EUR' })
      await loadAll()
    } catch (e) { showToast(e.message, 'error') }
  }
  const handleUpdateSupp = async (partId) => {
    try {
      await api.updateSupplierPart(partId, { ...suppForm, price: suppForm.price ? parseFloat(suppForm.price) : null, stock: suppForm.stock ? parseInt(suppForm.stock) : null })
      showToast(t('edit.toast_supp_updated')); setEditingSupp(null); await loadAll()
    } catch (e) { showToast(e.message, 'error') }
  }
  const handleDeleteSupp = async () => {
    if (!deleteSuppDialog) return
    try { await api.deleteSupplierPart(deleteSuppDialog); showToast(t('edit.toast_supp_deleted')); await loadAll() }
    catch (e) { showToast(e.message, 'error') }
    setDeleteSuppDialog(null)
  }

  const mainMpnId = comp?.mpns?.find(m => m.preferred)?.id

  if (loading) return <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}><CircularProgress /></Box>
  if (!comp) return null

  return (
    <>
      <Breadcrumbs sx={{ mb: 2, fontSize: 13 }}>
        <Link underline="hover" color="inherit" sx={{ cursor: 'pointer' }} onClick={() => navigate('/')}>{t('nav.components')}</Link>
        <Link underline="hover" color="inherit" sx={{ cursor: 'pointer' }} onClick={() => navigate(`/components/${id}`)}>
          {comp.description}
        </Link>
        <Typography color="text.primary" fontSize={13}>{t('common.edit')}</Typography>
      </Breadcrumbs>

      <Card>
        <Tabs value={tab} onChange={(_, v) => setTab(v)}
          sx={{ px: 2, borderBottom: '1px solid #e2e8f0',
            '& .MuiTab-root': { textTransform: 'none', fontWeight: 600, fontSize: 13 },
            '& .Mui-selected': { color: '#2563eb' },
            '& .MuiTabs-indicator': { backgroundColor: '#2563eb' },
          }}>
          <Tab label={t('edit.tab_component')} />
          <Tab label={t('detail.section_fields')} />
          <Tab label={t('edit.tab_mpn_suppliers')} />
        </Tabs>

        <CardContent>
          {/* ═══ TAB 0: Componente ═══ */}
          <TabPanel value={tab} index={0}>
            <InfoBar>
              <Typography sx={{ color: '#94a3b8', fontSize: 12 }}>ID</Typography>
              <Chip label={comp.id} size="small" color="info" variant="outlined" />
              <Typography sx={{ color: '#94a3b8', fontSize: 12 }}>{t('col.category')}</Typography>
              <Typography sx={{ fontWeight: 500, fontSize: 13 }}>{comp.category_path}</Typography>
              <Typography sx={{ color: '#94a3b8', fontSize: 12, ml: 'auto', fontStyle: 'italic' }}>{t('edit.readonly')}</Typography>
            </InfoBar>

            <TextField label={t('col.description')} required fullWidth size="small" sx={{ mb: 2.5 }}
              value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
              error={!form.description.trim()} helperText={!form.description.trim() ? t('edit.required_field') : ''} />
            <TextField label={t('detail.f_description_long')} fullWidth size="small" multiline rows={3} sx={{ mb: 2.5 }}
              value={form.description_long} onChange={e => setForm(f => ({ ...f, description_long: e.target.value }))} />
            <TextField label={t('detail.f_keywords')} fullWidth size="small" sx={{ mb: 2.5 }}
              value={form.keywords} onChange={e => setForm(f => ({ ...f, keywords: e.target.value }))} />

            <Section label={t('edit.section_main_mpn')} />
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2, mb: 2.5 }}>
              <Autocomplete freeSolo size="small" options={manufacturers.map(m => m.name)}
                value={form.manufacturer}
                onInputChange={(_, v) => setForm(f => ({ ...f, manufacturer: v }))}
                renderInput={(p) => <TextField {...p} label={t('col.manufacturer')} required
                  error={!form.manufacturer.trim()} helperText={!form.manufacturer.trim() ? t('edit.required_field') : ''} />} />
              <TextField label="MPN" required size="small"
                value={form.mpn} onChange={e => setForm(f => ({ ...f, mpn: e.target.value }))}
                error={!form.mpn.trim()} helperText={!form.mpn.trim() ? t('edit.required_field') : ''} />
            </Box>
            <TextField label={t('edit.datasheet_url')} fullWidth size="small" sx={{ mb: 2.5 }}
              value={form.datasheet} onChange={e => setForm(f => ({ ...f, datasheet: e.target.value }))} />

            <Section label="KiCad" />
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2, mb: 3 }}>
              <TextField label="Symbol (lib:name)" size="small"
                value={form.symbol} onChange={e => setForm(f => ({ ...f, symbol: e.target.value }))} />
              <TextField label="Footprint (lib:name)" size="small"
                value={form.footprint} onChange={e => setForm(f => ({ ...f, footprint: e.target.value }))} />
            </Box>

            <Divider sx={{ mb: 2 }} />
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <Button variant="contained" color="error" startIcon={<DeleteIcon />}
                onClick={() => setDeleteDialog(true)}>
                {t('edit.delete_component')}
              </Button>
              <Box sx={{ display: 'flex', gap: 1.5 }}>
                <Button variant="outlined" onClick={() => navigate(`/components/${id}`)}>{t('common.cancel')}</Button>
                <Button variant="contained" startIcon={saving ? <CircularProgress size={16} color="inherit" /> : <SaveIcon />}
                  disabled={saving}
                  sx={{ bgcolor: '#2563eb', '&:hover': { bgcolor: '#1d4ed8' } }}
                  onClick={handleSaveComponent}>
                  {t('edit.save_changes')}
                </Button>
              </Box>
            </Box>
          </TabPanel>

          {/* ═══ TAB 1: Fields ═══ */}
          <TabPanel value={tab} index={1}>
            <InfoBar>
              <Typography sx={{ color: '#94a3b8', fontSize: 12 }}>{t('col.category')}</Typography>
              <Typography sx={{ fontWeight: 500, fontSize: 13 }}>{comp.category_path}</Typography>
              <Typography sx={{ color: '#94a3b8', fontSize: 12, ml: 2 }}>ID</Typography>
              <Typography sx={{ fontWeight: 500, fontSize: 13 }}>{comp.id}</Typography>
              <Typography sx={{ color: '#94a3b8', fontSize: 12, ml: 2 }}>{t('col.description')}</Typography>
              <Typography sx={{ fontWeight: 500, fontSize: 13 }}>{comp.description}</Typography>
            </InfoBar>

            <Box sx={{ bgcolor: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 2, p: 2, mb: 3 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1.5 }}>
                <Typography sx={{ fontSize: 12, fontWeight: 700, color: '#059669', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Kicad_symbol_value
                </Typography>
                <Chip label={t('edit.value_on_symbol')} size="small" sx={{ bgcolor: '#059669', color: '#fff', fontSize: 10, height: 20 }} />
              </Box>
              <Typography sx={{ fontSize: 12, color: '#059669', mb: 1.5 }}>
                {t('edit.kicad_value_hint')}
              </Typography>
              <TextField fullWidth size="small" value={kicadValue}
                onChange={e => setKicadValue(e.target.value)}
                placeholder={t('edit.kicad_value_ph')}
                sx={{ '& .MuiOutlinedInput-root': { bgcolor: '#fff', '& fieldset': { borderColor: '#a7f3d0' } } }} />
            </Box>

            <Section label={t('edit.section_custom_props')} />
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr 40px', gap: 1.5, mb: 1, px: 0.5 }}>
              <Typography sx={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>field_name</Typography>
              <Typography sx={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>field_value</Typography>
              <span />
            </Box>
            {fields.map((f, i) => (
              <Box key={i} sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr 40px', gap: 1.5, mb: 1.5, alignItems: 'center' }}>
                <TextField size="small" value={f.field_name} onChange={e => updateField(i, 'field_name', e.target.value)} />
                <TextField size="small" value={f.field_value} onChange={e => updateField(i, 'field_value', e.target.value)} />
                <IconButton size="small" color="error" onClick={() => removeField(i)}><DeleteIcon fontSize="small" /></IconButton>
              </Box>
            ))}
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr 40px', gap: 1.5, mb: 2, alignItems: 'center' }}>
              <TextField size="small" placeholder={t('edit.new_field_ph')} value={newFieldName} onChange={e => setNewFieldName(e.target.value)}
                sx={{ '& .MuiOutlinedInput-root': { '& fieldset': { borderStyle: 'dashed' } } }} />
              <TextField size="small" placeholder={t('edit.value_ph')} value={newFieldValue} onChange={e => setNewFieldValue(e.target.value)}
                sx={{ '& .MuiOutlinedInput-root': { '& fieldset': { borderStyle: 'dashed' } } }} />
              <span />
            </Box>
            <Button startIcon={<AddIcon />} onClick={addField} sx={{ color: '#2563eb', mb: 3 }}>{t('edit.add_field')}</Button>

            <Divider sx={{ mb: 2 }} />
            <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Button variant="contained" startIcon={saving ? <CircularProgress size={16} color="inherit" /> : <SaveIcon />}
                disabled={saving} sx={{ bgcolor: '#2563eb', '&:hover': { bgcolor: '#1d4ed8' } }}
                onClick={handleSaveFields}>
                {t('edit.save_changes')}
              </Button>
            </Box>
          </TabPanel>

          {/* ═══ TAB 2: MPN e Suppliers ═══ */}
          <TabPanel value={tab} index={2}>
            <InfoBar>
              <Typography sx={{ color: '#94a3b8', fontSize: 12 }}>{t('edit.component_label')}</Typography>
              <Typography sx={{ fontWeight: 500, fontSize: 13 }}>ID {comp.id} — {comp.description}</Typography>
              <Chip label={comp.category_path} size="small" variant="outlined" sx={{ ml: 'auto' }} />
            </InfoBar>

            <Section label={t('detail.section_mpns')} />
            <Table size="small" sx={{ mb: 1 }}>
              <TableHead>
                <TableRow>
                  <TableCell>{t('col.manufacturer')}</TableCell><TableCell>MPN</TableCell><TableCell>Datasheet</TableCell>
                  <TableCell align="center" sx={{ width: 60 }}>{t('detail.th_preferred')}</TableCell>
                  <TableCell align="center" sx={{ width: 90 }}>{t('users.actions')}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {mpns.map(m => (
                  <TableRow key={m.id} sx={{ bgcolor: m.preferred ? '#f0fdf4' : 'transparent' }}>
                    {editingMpn === m.id ? (
                      <>
                        <TableCell><Autocomplete freeSolo size="small" options={manufacturers.map(x => x.name)} value={mpnForm.manufacturer}
                          onInputChange={(_, v) => setMpnForm(f => ({ ...f, manufacturer: v }))}
                          renderInput={(p) => <TextField {...p} size="small" />} /></TableCell>
                        <TableCell><TextField size="small" fullWidth value={mpnForm.mpn_code} onChange={e => setMpnForm(f => ({ ...f, mpn_code: e.target.value }))} /></TableCell>
                        <TableCell><TextField size="small" fullWidth value={mpnForm.datasheet} onChange={e => setMpnForm(f => ({ ...f, datasheet: e.target.value }))} /></TableCell>
                        <TableCell align="center"><StarIcon sx={{ color: m.preferred ? '#f59e0b' : '#cbd5e1', fontSize: 18 }} /></TableCell>
                        <TableCell align="center">
                          <IconButton size="small" color="success" onClick={() => handleUpdateMpn(m.id)}><CheckIcon fontSize="small" /></IconButton>
                          <IconButton size="small" onClick={() => setEditingMpn(null)}><CloseIcon fontSize="small" /></IconButton>
                        </TableCell>
                      </>
                    ) : (
                      <>
                        <TableCell sx={{ fontWeight: 500 }}>{m.manufacturer_name}</TableCell>
                        <TableCell sx={{ fontFamily: 'monospace', fontSize: 12 }}>{m.mpn_code}</TableCell>
                        <TableCell sx={{ fontSize: 12, color: '#2563eb', maxWidth: 170, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.datasheet || '—'}</TableCell>
                        <TableCell align="center">
                          {m.preferred ? <StarIcon sx={{ color: '#f59e0b', fontSize: 18 }} />
                            : <Tooltip title={t('edit.set_preferred')}><IconButton size="small" onClick={() => handleSetPreferred(m.id)}>
                              <StarBorderIcon sx={{ color: '#cbd5e1', fontSize: 18 }} /></IconButton></Tooltip>}
                        </TableCell>
                        <TableCell align="center">
                          {m.id === mainMpnId ? <Typography sx={{ color: '#cbd5e1', fontSize: 12 }}>—</Typography> : (
                            <>
                              <IconButton size="small" color="info" onClick={() => { setEditingMpn(m.id); setMpnForm({ manufacturer: m.manufacturer_name, mpn_code: m.mpn_code, datasheet: m.datasheet || '' }) }}>
                                <EditIcon fontSize="small" /></IconButton>
                              <IconButton size="small" color="error" onClick={() => setDeleteMpnDialog(m.id)}>
                                <DeleteIcon fontSize="small" /></IconButton>
                            </>
                          )}
                        </TableCell>
                      </>
                    )}
                  </TableRow>
                ))}
                {addingMpn && (
                  <TableRow>
                    <TableCell><Autocomplete freeSolo size="small" options={manufacturers.map(x => x.name)} value={newMpn.manufacturer}
                      onInputChange={(_, v) => setNewMpn(f => ({ ...f, manufacturer: v }))}
                      renderInput={(p) => <TextField {...p} size="small" placeholder={t('col.manufacturer')} />} /></TableCell>
                    <TableCell><TextField size="small" fullWidth placeholder={t('edit.mpn_code_ph')} value={newMpn.mpn_code} onChange={e => setNewMpn(f => ({ ...f, mpn_code: e.target.value }))} /></TableCell>
                    <TableCell><TextField size="small" fullWidth placeholder={t('edit.datasheet_url')} value={newMpn.datasheet} onChange={e => setNewMpn(f => ({ ...f, datasheet: e.target.value }))} /></TableCell>
                    <TableCell /><TableCell align="center">
                      <IconButton size="small" color="success" onClick={handleAddMpn}><CheckIcon fontSize="small" /></IconButton>
                      <IconButton size="small" onClick={() => setAddingMpn(false)}><CloseIcon fontSize="small" /></IconButton>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            <Typography sx={{ fontSize: 11, color: '#94a3b8', mb: 1 }}>{t('edit.first_mpn_hint')}</Typography>
            {!addingMpn && <Button startIcon={<AddIcon />} onClick={() => setAddingMpn(true)} sx={{ color: '#2563eb', mb: 4 }}>{t('edit.add_mpn')}</Button>}

            <Section label={t('detail.section_suppliers')} />
            <Table size="small" sx={{ mb: 1 }}>
              <TableHead>
                <TableRow>
                  <TableCell>{t('detail.th_mpn_ref')}</TableCell><TableCell>{t('detail.th_supplier')}</TableCell><TableCell>{t('detail.th_code')}</TableCell>
                  <TableCell>{t('detail.th_price')}</TableCell><TableCell>{t('detail.th_currency')}</TableCell><TableCell align="right">Stock</TableCell>
                  <TableCell align="center" sx={{ width: 90 }}>{t('users.actions')}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {suppliers.map(s => (
                  <TableRow key={s.id}>
                    {editingSupp === s.id ? (
                      <>
                        <TableCell sx={{ fontFamily: 'monospace', fontSize: 12 }}>{s.mpn_code}</TableCell>
                        <TableCell><TextField size="small" fullWidth value={suppForm.supplier_name} onChange={e => setSuppForm(f => ({ ...f, supplier_name: e.target.value }))} /></TableCell>
                        <TableCell><TextField size="small" fullWidth value={suppForm.supplier_code} onChange={e => setSuppForm(f => ({ ...f, supplier_code: e.target.value }))} /></TableCell>
                        <TableCell><TextField size="small" type="number" value={suppForm.price} onChange={e => setSuppForm(f => ({ ...f, price: e.target.value }))} sx={{ width: 90 }} /></TableCell>
                        <TableCell><FormControl size="small" sx={{ minWidth: 70 }}><Select value={suppForm.currency} onChange={e => setSuppForm(f => ({ ...f, currency: e.target.value }))}>
                          {currencies.map(c => <MenuItem key={c.code} value={c.code}>{c.code}</MenuItem>)}
                          {!currencies.length && <MenuItem value="EUR">EUR</MenuItem>}</Select></FormControl></TableCell>
                        <TableCell><TextField size="small" type="number" value={suppForm.stock} onChange={e => setSuppForm(f => ({ ...f, stock: e.target.value }))} sx={{ width: 80 }} /></TableCell>
                        <TableCell align="center">
                          <IconButton size="small" color="success" onClick={() => handleUpdateSupp(s.id)}><CheckIcon fontSize="small" /></IconButton>
                          <IconButton size="small" onClick={() => setEditingSupp(null)}><CloseIcon fontSize="small" /></IconButton>
                        </TableCell>
                      </>
                    ) : (
                      <>
                        <TableCell sx={{ fontFamily: 'monospace', fontSize: 12 }}>{s.mpn_code}</TableCell>
                        <TableCell>{s.supplier_name}</TableCell>
                        <TableCell sx={{ fontFamily: 'monospace', fontSize: 12, color: '#64748b' }}>{s.supplier_code}</TableCell>
                        <TableCell>{s.price != null ? Number(s.price).toFixed(4) : '—'}</TableCell>
                        <TableCell sx={{ color: '#64748b' }}>{s.currency}</TableCell>
                        <TableCell align="right">{s.stock != null ? Number(s.stock).toLocaleString() : '—'}</TableCell>
                        <TableCell align="center">
                          <IconButton size="small" color="info" onClick={() => { setEditingSupp(s.id); setSuppForm({ supplier_name: s.supplier_name, supplier_code: s.supplier_code, price: s.price || '', stock: s.stock || '', currency: s.currency || 'EUR' }) }}>
                            <EditIcon fontSize="small" /></IconButton>
                          <IconButton size="small" color="error" onClick={() => setDeleteSuppDialog(s.id)}>
                            <DeleteIcon fontSize="small" /></IconButton>
                        </TableCell>
                      </>
                    )}
                  </TableRow>
                ))}
                {addingSupp && (
                  <TableRow>
                    <TableCell><FormControl size="small" fullWidth><Select value={newSupp.mpn_id} onChange={e => setNewSupp(f => ({ ...f, mpn_id: e.target.value }))} displayEmpty>
                      <MenuItem value="" disabled>{t('edit.mpn_select_ph')}</MenuItem>{mpns.map(m => <MenuItem key={m.id} value={m.id}>{m.mpn_code}</MenuItem>)}</Select></FormControl></TableCell>
                    <TableCell><TextField size="small" fullWidth placeholder={t('detail.th_supplier')} value={newSupp.supplier_name} onChange={e => setNewSupp(f => ({ ...f, supplier_name: e.target.value }))} /></TableCell>
                    <TableCell><TextField size="small" fullWidth placeholder={t('detail.th_code')} value={newSupp.supplier_code} onChange={e => setNewSupp(f => ({ ...f, supplier_code: e.target.value }))} /></TableCell>
                    <TableCell><TextField size="small" type="number" placeholder="0.00" value={newSupp.price} onChange={e => setNewSupp(f => ({ ...f, price: e.target.value }))} sx={{ width: 90 }} /></TableCell>
                    <TableCell><FormControl size="small" sx={{ minWidth: 70 }}><Select value={newSupp.currency} onChange={e => setNewSupp(f => ({ ...f, currency: e.target.value }))}>
                      {currencies.map(c => <MenuItem key={c.code} value={c.code}>{c.code}</MenuItem>)}
                      {!currencies.length && <MenuItem value="EUR">EUR</MenuItem>}</Select></FormControl></TableCell>
                    <TableCell><TextField size="small" type="number" placeholder="0" value={newSupp.stock} onChange={e => setNewSupp(f => ({ ...f, stock: e.target.value }))} sx={{ width: 80 }} /></TableCell>
                    <TableCell align="center">
                      <IconButton size="small" color="success" onClick={handleAddSupp}><CheckIcon fontSize="small" /></IconButton>
                      <IconButton size="small" onClick={() => setAddingSupp(false)}><CloseIcon fontSize="small" /></IconButton>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            {!addingSupp && <Button startIcon={<AddIcon />} onClick={() => setAddingSupp(true)} sx={{ color: '#2563eb', mb: 3 }}>{t('edit.add_supplier')}</Button>}

            <Divider sx={{ mb: 2 }} />
            <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Button variant="outlined" startIcon={<ArrowBackIcon />} onClick={() => navigate(`/components/${id}`)}>
                {t('edit.back_to_detail')}
              </Button>
            </Box>
          </TabPanel>
        </CardContent>
      </Card>

      {/* Delete component dialog */}
      <ConfirmDialog open={deleteDialog}
        title={t('edit.delete_component')}
        message={t('edit.confirm_delete_component', { name: comp.description })}
        onConfirm={handleDelete} onCancel={() => setDeleteDialog(false)} />

      {/* Delete MPN dialog */}
      <ConfirmDialog open={!!deleteMpnDialog}
        title={t('edit.delete_mpn')}
        message={t('edit.confirm_delete_mpn')}
        onConfirm={handleDeleteMpn} onCancel={() => setDeleteMpnDialog(null)} />

      {/* Delete supplier dialog */}
      <ConfirmDialog open={!!deleteSuppDialog}
        title={t('edit.delete_supplier')}
        message={t('edit.confirm_delete_supplier')}
        onConfirm={handleDeleteSupp} onCancel={() => setDeleteSuppDialog(null)} />
    </>
  )
}
