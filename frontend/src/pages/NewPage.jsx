import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Card, CardContent, Typography, Button, Box, Tabs, Tab, TextField,
  Table, TableHead, TableRow, TableCell, TableBody, Divider,
  Breadcrumbs, Link, Chip, IconButton, Tooltip, Alert,
  Autocomplete, Select, MenuItem, FormControl,
} from '@mui/material'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import ArrowForwardIcon from '@mui/icons-material/ArrowForward'
import SaveIcon from '@mui/icons-material/Save'
import DeleteIcon from '@mui/icons-material/Delete'
import EditIcon from '@mui/icons-material/Edit'
import AddIcon from '@mui/icons-material/Add'
import StarIcon from '@mui/icons-material/Star'
import StarBorderIcon from '@mui/icons-material/StarBorder'
import CloseIcon from '@mui/icons-material/Close'
import CheckIcon from '@mui/icons-material/Check'
import CategoryMegaMenu from '../components/CategoryMegaMenu'
import { api } from '../api'
import { useT } from '../i18n'

/* ─── Helpers ─── */
function TabPanel({ children, value, index }) {
  return value === index ? <Box sx={{ pt: 3 }}>{children}</Box> : null
}

function InfoBar({ children }) {
  return (
    <Box sx={{ bgcolor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 2, px: 2, py: 1.5, mb: 3, display: 'flex', alignItems: 'center', gap: 1.5, fontSize: 13 }}>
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

const GREEN = '#059669'
const GREEN_HOVER = '#047857'

export default function NewPage({ showToast }) {
  const navigate = useNavigate()
  const t = useT()
  const [tab, setTab] = useState(0)

  // Lookups
  const [categories, setCategories] = useState([])
  const [manufacturers, setManufacturers] = useState([])
  const [currencies, setCurrencies] = useState([])

  // Tab 0: Category
  const [selectedCatId, setSelectedCatId] = useState(null)
  const [newCatPath, setNewCatPath] = useState('')

  // Tab 1: Component form
  const [form, setForm] = useState({
    description: '', description_long: '', keywords: '',
    manufacturer: '', mpn: '', datasheet: '',
    symbol: '', footprint: '',
  })
  const [createdId, setCreatedId] = useState(null)
  // Suggerimenti descrizione dalla categoria selezionata (inserimento uniforme)
  const [descSuggestions, setDescSuggestions] = useState([])
  const [sugg, setSugg] = useState({})   // values already used in the category, per field

  // Tab 2: Fields
  const [kicadValue, setKicadValue] = useState('')
  const [fields, setFields] = useState([])
  const [newFieldName, setNewFieldName] = useState('')
  const [newFieldValue, setNewFieldValue] = useState('')
  const [fieldSuggestions, setFieldSuggestions] = useState([])

  // Tab 3: MPN & Suppliers
  const [mpns, setMpns] = useState([])
  const [addingMpn, setAddingMpn] = useState(false)
  const [newMpn, setNewMpn] = useState({ manufacturer: '', mpn_code: '', datasheet: '' })
  const [suppliers, setSuppliers] = useState([])
  const [addingSupp, setAddingSupp] = useState(false)
  const [newSupp, setNewSupp] = useState({ mpn_id: '', supplier_name: '', supplier_code: '', price: '', stock: '', currency: 'EUR' })
  const [editingMpn, setEditingMpn] = useState(null)
  const [mpnForm, setMpnForm] = useState({})
  const [editingSupp, setEditingSupp] = useState(null)
  const [suppForm, setSuppForm] = useState({})

  // Load lookups
  useEffect(() => {
    Promise.all([api.getCategories(), api.getManufacturers(), api.getCurrencies()])
      .then(([cats, mfrs, currs]) => {
        setCategories(cats)
        setManufacturers(mfrs)
        setCurrencies(currs)
        if (cats.length) setSelectedCatId(cats[cats.length - 1].id)
      })
      .catch(e => showToast(e.message, 'error'))
  }, [])

  const selectedCat = categories.find(c => c.id === selectedCatId)

  // Suggested field names: those already present in the category (dedicated endpoint
  // + keys of the aggregated values), without duplicates
  const fieldNameOptions = Array.from(new Set([
    ...(fieldSuggestions || []),
    ...Object.keys(sugg.fields || {}),
  ])).sort()
  // Values already used for a given field name in the category
  const valueOptions = (name) => (sugg.fields || {})[name] || []

  // On category change, reload the description suggestions.
  // Error/404 → empty list, does not block the form.
  useEffect(() => {
    if (!selectedCatId) { setDescSuggestions([]); setSugg({}); return }
    api.getCategorySuggestions(selectedCatId)
      .then(s => {
        setSugg(s || {})
        setDescSuggestions(Array.isArray(s?.description) ? s.description : [])
      })
      .catch(() => { setSugg({}); setDescSuggestions([]) })
  }, [selectedCatId])

  // ── Tab 0: Select / create category → go to Tab 1 ──
  const handleCatNext = async () => {
    if (newCatPath.trim()) {
      try {
        const res = await api.createCategory(newCatPath.trim())
        setSelectedCatId(res.id)
        const cats = await api.getCategories()
        setCategories(cats)
        setNewCatPath('')
        showToast(t('new.toast_cat_created'))
      } catch (e) {
        showToast(e.message, 'error')
        return
      }
    }
    if (!selectedCatId) {
      showToast(t('new.err_select_category'), 'error')
      return
    }
    setTab(1)
  }

  // ── Tab 1: Create component → go to Tab 2 ──
  const handleCreateComponent = async () => {
    if (!form.description.trim()) {
      showToast(t('edit.err_description_required'), 'error')
      return
    }
    if (!form.manufacturer.trim() || !form.mpn.trim()) {
      showToast(t('edit.err_mpn_required'), 'error')
      return
    }
    try {
      const data = {
        ...form,
        category_id: selectedCatId,
        fields: kicadValue.trim()
          ? [{ field_name: 'Kicad_symbol_value', field_value: kicadValue }]
          : [],
      }
      const res = await api.createComponent(data)
      setCreatedId(res.id)
      showToast(t('new.toast_comp_created'))

      // Load field suggestions for category
      try {
        const sugg = await api.getFieldSuggestions(res.id)
        setFieldSuggestions(sugg)
        setFields(sugg.map(name => ({ field_name: name, field_value: '' })))
      } catch (_) { /* ignore */ }

      setTab(2)
    } catch (e) {
      showToast(e.message, 'error')
    }
  }

  // ── Tab 2: Save fields → go to Tab 3 ──
  const handleSaveFields = async () => {
    try {
      const allFields = [
        ...(kicadValue.trim() ? [{ field_name: 'Kicad_symbol_value', field_value: kicadValue }] : []),
        ...fields.filter(f => f.field_name.trim() && f.field_value.trim()),
      ]
      await api.saveFields(createdId, allFields)
      showToast(t('new.toast_fields_saved'))

      // Load mpns for tab 3
      const mpnData = await api.getMpns(createdId)
      setMpns(mpnData)

      setTab(3)
    } catch (e) {
      showToast(e.message, 'error')
    }
  }

  const addField = () => {
    if (!newFieldName.trim()) return
    setFields(prev => [...prev, { field_name: newFieldName, field_value: newFieldValue }])
    setNewFieldName('')
    setNewFieldValue('')
  }

  const removeField = (idx) => setFields(prev => prev.filter((_, i) => i !== idx))
  const updateField = (idx, key, val) => setFields(prev => prev.map((f, i) => i === idx ? { ...f, [key]: val } : f))

  // ── Tab 3: MPN & Supplier actions ──
  const reloadMpnSupp = async () => {
    const [mpnData, suppData] = await Promise.all([
      api.getMpns(createdId),
      api.getSuppliers(createdId),
    ])
    setMpns(mpnData)
    setSuppliers(suppData)
  }

  const handleAddMpn = async () => {
    if (!newMpn.manufacturer.trim() || !newMpn.mpn_code.trim()) {
      showToast(t('edit.err_mpn_required'), 'error'); return
    }
    try {
      await api.addMpn(createdId, newMpn)
      showToast(t('edit.toast_mpn_added'))
      setAddingMpn(false)
      setNewMpn({ manufacturer: '', mpn_code: '', datasheet: '' })
      await reloadMpnSupp()
    } catch (e) { showToast(e.message, 'error') }
  }

  const handleUpdateMpn = async (mpnId) => {
    try {
      await api.updateMpn(mpnId, mpnForm)
      showToast(t('edit.toast_mpn_updated'))
      setEditingMpn(null)
      await reloadMpnSupp()
    } catch (e) { showToast(e.message, 'error') }
  }

  const handleDeleteMpn = async (mpnId) => {
    try {
      await api.deleteMpn(mpnId)
      showToast(t('edit.toast_mpn_deleted'))
      await reloadMpnSupp()
    } catch (e) { showToast(e.message, 'error') }
  }

  const handleSetPreferred = async (mpnId) => {
    try {
      await api.setPreferred(createdId, mpnId)
      showToast(t('edit.toast_preferred_updated'))
      await reloadMpnSupp()
    } catch (e) { showToast(e.message, 'error') }
  }

  const handleAddSupp = async () => {
    if (!newSupp.supplier_name.trim() || !newSupp.mpn_id) {
      showToast(t('edit.err_supp_required'), 'error'); return
    }
    try {
      await api.addSupplierPart({
        ...newSupp,
        price: newSupp.price ? parseFloat(newSupp.price) : null,
        stock: newSupp.stock ? parseInt(newSupp.stock) : null,
      })
      showToast(t('edit.toast_supp_added'))
      setAddingSupp(false)
      setNewSupp({ mpn_id: '', supplier_name: '', supplier_code: '', price: '', stock: '', currency: 'EUR' })
      await reloadMpnSupp()
    } catch (e) { showToast(e.message, 'error') }
  }

  const handleUpdateSupp = async (partId) => {
    try {
      await api.updateSupplierPart(partId, {
        ...suppForm,
        price: suppForm.price ? parseFloat(suppForm.price) : null,
        stock: suppForm.stock ? parseInt(suppForm.stock) : null,
      })
      showToast(t('edit.toast_supp_updated'))
      setEditingSupp(null)
      await reloadMpnSupp()
    } catch (e) { showToast(e.message, 'error') }
  }

  const handleDeleteSupp = async (partId) => {
    try {
      await api.deleteSupplierPart(partId)
      showToast(t('edit.toast_supp_deleted'))
      await reloadMpnSupp()
    } catch (e) { showToast(e.message, 'error') }
  }

  const mainMpnId = mpns.find(m => m.preferred)?.id

  return (
    <>
      <Breadcrumbs sx={{ mb: 2, fontSize: 13 }}>
        <Link underline="hover" color="inherit" sx={{ cursor: 'pointer' }} onClick={() => navigate('/')}>{t('nav.components')}</Link>
        <Typography color="text.primary" fontSize={13}>{t('list.new_component')}</Typography>
      </Breadcrumbs>

      <Card>
        <Tabs
          value={tab}
          onChange={(_, v) => {
            // Only allow going to tabs that are unlocked
            if (v === 0) setTab(0)
            if (v === 1 && selectedCatId) setTab(1)
            if (v === 2 && createdId) setTab(2)
            if (v === 3 && createdId) setTab(3)
          }}
          sx={{ px: 2, borderBottom: '1px solid #e2e8f0',
            '& .MuiTab-root': { textTransform: 'none', fontWeight: 600, fontSize: 13 },
            '& .Mui-selected': { color: GREEN },
            '& .MuiTabs-indicator': { backgroundColor: GREEN },
          }}
        >
          <Tab label={t('col.category')} />
          <Tab label={t('edit.tab_component')} disabled={!selectedCatId} />
          <Tab label={t('detail.section_fields')} disabled={!createdId} />
          <Tab label={t('edit.tab_mpn_suppliers')} disabled={!createdId} />
        </Tabs>

        <CardContent>
          {/* ════════════════════════════════════════
              TAB 0: Categoria
              ════════════════════════════════════════ */}
          <TabPanel value={tab} index={0}>
            <Typography sx={{ color: '#64748b', fontSize: 14, mb: 3 }}>
              {t('new.cat_intro')}
            </Typography>

            <Box sx={{ mb: 3 }}>
              <CategoryMegaMenu
                categories={categories}
                value={selectedCatId}
                label={t('new.existing_category')}
                onChange={cat => setSelectedCatId(cat ? cat.id : null)}
              />
            </Box>

            <Section label={t('new.or_create_new')} />
            <TextField fullWidth size="small" label={t('new.new_category_label')}
              placeholder={t('new.new_category_ph')}
              value={newCatPath} onChange={e => setNewCatPath(e.target.value)}
              sx={{ mb: 3 }} />

            <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Button variant="contained" endIcon={<ArrowForwardIcon />}
                sx={{ bgcolor: GREEN, '&:hover': { bgcolor: GREEN_HOVER } }}
                onClick={handleCatNext}>
                {t('new.next')}
              </Button>
            </Box>
          </TabPanel>

          {/* ════════════════════════════════════════
              TAB 1: Componente
              ════════════════════════════════════════ */}
          <TabPanel value={tab} index={1}>
            <InfoBar>
              <Typography sx={{ color: '#94a3b8', fontSize: 12 }}>{t('col.category')}</Typography>
              <Typography sx={{ fontWeight: 500, fontSize: 13 }}>{selectedCat?.path}</Typography>
            </InfoBar>

            <Autocomplete freeSolo fullWidth size="small" sx={{ mb: 2.5 }}
              options={descSuggestions}
              value={form.description}
              onInputChange={(_, v) => setForm(f => ({ ...f, description: v }))}
              renderInput={(p) => (
                <TextField {...p} label={t('col.description')} required
                  helperText={descSuggestions.length
                    ? t('new.desc_helper')
                    : ''} />
              )} />
            <Autocomplete freeSolo fullWidth size="small" sx={{ mb: 2.5 }}
              options={sugg.description_long || []}
              value={form.description_long}
              onInputChange={(_, v) => setForm(f => ({ ...f, description_long: v }))}
              renderInput={(p) => <TextField {...p} label={t('detail.f_description_long')} multiline rows={3} />} />
            <Autocomplete freeSolo fullWidth size="small" sx={{ mb: 2.5 }}
              options={sugg.keywords || []}
              value={form.keywords}
              onInputChange={(_, v) => setForm(f => ({ ...f, keywords: v }))}
              renderInput={(p) => <TextField {...p} label={t('detail.f_keywords')} />} />

            <Section label={t('edit.section_main_mpn')} />
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2, mb: 2.5 }}>
              <Autocomplete freeSolo size="small"
                options={[
                  ...(sugg.manufacturer || []),
                  ...manufacturers.map(m => m.name).filter(n => !(sugg.manufacturer || []).includes(n)),
                ]}
                groupBy={(o) => (sugg.manufacturer || []).includes(o) ? t('new.sugg_in_category') : t('new.sugg_all')}
                value={form.manufacturer}
                onInputChange={(_, v) => setForm(f => ({ ...f, manufacturer: v }))}
                renderInput={(p) => <TextField {...p} label={t('col.manufacturer')} required />} />
              <TextField label="MPN" required size="small"
                value={form.mpn} onChange={e => setForm(f => ({ ...f, mpn: e.target.value }))} />
            </Box>
            <Autocomplete freeSolo fullWidth size="small" sx={{ mb: 2.5 }}
              options={sugg.datasheet || []}
              value={form.datasheet}
              onInputChange={(_, v) => setForm(f => ({ ...f, datasheet: v }))}
              renderInput={(p) => <TextField {...p} label={t('edit.datasheet_url')} />} />

            <Section label={t('new.kicad_optional')} />
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2, mb: 3 }}>
              <Autocomplete freeSolo size="small" options={sugg.symbol || []}
                value={form.symbol}
                onInputChange={(_, v) => setForm(f => ({ ...f, symbol: v }))}
                renderInput={(p) => <TextField {...p} label="Symbol (lib:name)" />} />
              <Autocomplete freeSolo size="small" options={sugg.footprint || []}
                value={form.footprint}
                onInputChange={(_, v) => setForm(f => ({ ...f, footprint: v }))}
                renderInput={(p) => <TextField {...p} label="Footprint (lib:name)" />} />
            </Box>

            <Divider sx={{ mb: 2 }} />
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1.5 }}>
              <Button variant="outlined" startIcon={<ArrowBackIcon />} onClick={() => setTab(0)}>{t('common.back')}</Button>
              <Button variant="contained" endIcon={<ArrowForwardIcon />}
                sx={{ bgcolor: GREEN, '&:hover': { bgcolor: GREEN_HOVER } }}
                onClick={handleCreateComponent}>
                {t('new.create_component')}
              </Button>
            </Box>
          </TabPanel>

          {/* ════════════════════════════════════════
              TAB 2: Fields
              ════════════════════════════════════════ */}
          <TabPanel value={tab} index={2}>
            <InfoBar>
              <Typography sx={{ color: '#94a3b8', fontSize: 12 }}>{t('col.category')}</Typography>
              <Typography sx={{ fontWeight: 500, fontSize: 13 }}>{selectedCat?.path}</Typography>
              <Typography sx={{ color: '#94a3b8', fontSize: 12, ml: 2 }}>ID</Typography>
              <Typography sx={{ fontWeight: 500, fontSize: 13 }}>{createdId}</Typography>
              <Typography sx={{ color: '#94a3b8', fontSize: 12, ml: 2 }}>{t('col.description')}</Typography>
              <Typography sx={{ fontWeight: 500, fontSize: 13 }}>{form.description}</Typography>
            </InfoBar>

            {/* Kicad_symbol_value */}
            <Box sx={{ bgcolor: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 2, p: 2, mb: 3 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1.5 }}>
                <Typography sx={{ fontSize: 12, fontWeight: 700, color: GREEN, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  Kicad_symbol_value
                </Typography>
                <Chip label={t('edit.value_on_symbol')} size="small" sx={{ bgcolor: GREEN, color: '#fff', fontSize: 10, height: 20 }} />
              </Box>
              <Typography sx={{ fontSize: 12, color: GREEN, mb: 1.5 }}>
                {t('edit.kicad_value_hint')}
              </Typography>
              <Autocomplete freeSolo fullWidth size="small" options={sugg.kicad_value || []}
                value={kicadValue}
                onInputChange={(_, v) => setKicadValue(v)}
                renderInput={(p) => (
                  <TextField {...p} placeholder={t('edit.kicad_value_ph')}
                    sx={{ '& .MuiOutlinedInput-root': { bgcolor: '#fff', '& fieldset': { borderColor: '#a7f3d0' } } }} />
                )} />
            </Box>

            <Section label={t('edit.section_custom_props')} />

            {fieldSuggestions.length > 0 && (
              <Alert severity="success" sx={{ mb: 2, fontSize: 12 }}>
                {t('new.fields_suggested_hint')}
              </Alert>
            )}

            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr 40px', gap: 1.5, mb: 1, px: 0.5 }}>
              <Typography sx={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>field_name</Typography>
              <Typography sx={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>field_value</Typography>
              <span />
            </Box>
            {fields.map((f, i) => (
              <Box key={i} sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr 40px', gap: 1.5, mb: 1.5, alignItems: 'center' }}>
                <Autocomplete freeSolo size="small" options={fieldNameOptions}
                  value={f.field_name}
                  onInputChange={(_, v) => updateField(i, 'field_name', v)}
                  renderInput={(p) => (
                    <TextField {...p} sx={{ '& .MuiOutlinedInput-root': { bgcolor: '#eff6ff' } }} />
                  )} />
                <Autocomplete freeSolo size="small" options={valueOptions(f.field_name)}
                  value={f.field_value}
                  onInputChange={(_, v) => updateField(i, 'field_value', v)}
                  renderInput={(p) => <TextField {...p} placeholder={t('new.to_fill_ph')} />} />
                <IconButton size="small" color="error" onClick={() => removeField(i)}>
                  <DeleteIcon fontSize="small" />
                </IconButton>
              </Box>
            ))}
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr 40px', gap: 1.5, mb: 2, alignItems: 'center' }}>
              <Autocomplete freeSolo size="small" options={fieldNameOptions}
                value={newFieldName}
                onInputChange={(_, v) => setNewFieldName(v)}
                renderInput={(p) => (
                  <TextField {...p} placeholder={t('edit.new_field_ph')}
                    sx={{ '& .MuiOutlinedInput-root': { '& fieldset': { borderStyle: 'dashed' } } }} />
                )} />
              <Autocomplete freeSolo size="small" options={valueOptions(newFieldName)}
                value={newFieldValue}
                onInputChange={(_, v) => setNewFieldValue(v)}
                renderInput={(p) => (
                  <TextField {...p} placeholder={t('edit.value_ph')}
                    sx={{ '& .MuiOutlinedInput-root': { '& fieldset': { borderStyle: 'dashed' } } }} />
                )} />
              <span />
            </Box>
            <Button startIcon={<AddIcon />} onClick={addField} sx={{ color: GREEN, mb: 3 }}>
              {t('edit.add_field')}
            </Button>

            <Divider sx={{ mb: 2 }} />
            <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Button variant="contained" endIcon={<ArrowForwardIcon />}
                sx={{ bgcolor: GREEN, '&:hover': { bgcolor: GREEN_HOVER } }}
                onClick={handleSaveFields}>
                {t('new.save_continue')}
              </Button>
            </Box>
          </TabPanel>

          {/* ════════════════════════════════════════
              TAB 3: MPN e Suppliers
              ════════════════════════════════════════ */}
          <TabPanel value={tab} index={3}>
            <InfoBar>
              <Typography sx={{ color: '#94a3b8', fontSize: 12 }}>{t('edit.component_label')}</Typography>
              <Typography sx={{ fontWeight: 500, fontSize: 13 }}>ID {createdId} — {form.description}</Typography>
              <Chip label={selectedCat?.path} size="small" variant="outlined" sx={{ ml: 'auto' }} />
            </InfoBar>

            {/* MPN Table */}
            <Section label={t('detail.section_mpns')} />
            <Table size="small" sx={{ mb: 1 }}>
              <TableHead>
                <TableRow>
                  <TableCell>{t('col.manufacturer')}</TableCell>
                  <TableCell>MPN</TableCell>
                  <TableCell>Datasheet</TableCell>
                  <TableCell align="center" sx={{ width: 60 }}>{t('detail.th_preferred')}</TableCell>
                  <TableCell align="center" sx={{ width: 90 }}>{t('users.actions')}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {mpns.map(m => (
                  <TableRow key={m.id} sx={{ bgcolor: m.preferred ? '#f0fdf4' : 'transparent' }}>
                    {editingMpn === m.id ? (
                      <>
                        <TableCell>
                          <Autocomplete freeSolo size="small" options={manufacturers.map(x => x.name)}
                            value={mpnForm.manufacturer}
                            onInputChange={(_, v) => setMpnForm(f => ({ ...f, manufacturer: v }))}
                            renderInput={(p) => <TextField {...p} size="small" />} />
                        </TableCell>
                        <TableCell><TextField size="small" fullWidth value={mpnForm.mpn_code}
                          onChange={e => setMpnForm(f => ({ ...f, mpn_code: e.target.value }))} /></TableCell>
                        <TableCell><TextField size="small" fullWidth value={mpnForm.datasheet}
                          onChange={e => setMpnForm(f => ({ ...f, datasheet: e.target.value }))} /></TableCell>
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
                        <TableCell sx={{ fontSize: 12, color: '#2563eb', maxWidth: 170, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {m.datasheet || '—'}</TableCell>
                        <TableCell align="center">
                          {m.preferred
                            ? <StarIcon sx={{ color: '#f59e0b', fontSize: 18 }} />
                            : <Tooltip title={t('edit.set_preferred')}><IconButton size="small" onClick={() => handleSetPreferred(m.id)}>
                                <StarBorderIcon sx={{ color: '#cbd5e1', fontSize: 18 }} /></IconButton></Tooltip>}
                        </TableCell>
                        <TableCell align="center">
                          {m.id === mainMpnId ? (
                            <Typography sx={{ color: '#cbd5e1', fontSize: 12 }}>—</Typography>
                          ) : (
                            <>
                              <IconButton size="small" color="info"
                                onClick={() => { setEditingMpn(m.id); setMpnForm({ manufacturer: m.manufacturer_name, mpn_code: m.mpn_code, datasheet: m.datasheet || '' }) }}>
                                <EditIcon fontSize="small" /></IconButton>
                              <IconButton size="small" color="error" onClick={() => handleDeleteMpn(m.id)}>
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
                    <TableCell>
                      <Autocomplete freeSolo size="small" options={manufacturers.map(x => x.name)}
                        value={newMpn.manufacturer}
                        onInputChange={(_, v) => setNewMpn(f => ({ ...f, manufacturer: v }))}
                        renderInput={(p) => <TextField {...p} size="small" placeholder={t('col.manufacturer')} />} />
                    </TableCell>
                    <TableCell><TextField size="small" fullWidth placeholder={t('edit.mpn_code_ph')}
                      value={newMpn.mpn_code} onChange={e => setNewMpn(f => ({ ...f, mpn_code: e.target.value }))} /></TableCell>
                    <TableCell><TextField size="small" fullWidth placeholder={t('edit.datasheet_url')}
                      value={newMpn.datasheet} onChange={e => setNewMpn(f => ({ ...f, datasheet: e.target.value }))} /></TableCell>
                    <TableCell />
                    <TableCell align="center">
                      <IconButton size="small" color="success" onClick={handleAddMpn}><CheckIcon fontSize="small" /></IconButton>
                      <IconButton size="small" onClick={() => setAddingMpn(false)}><CloseIcon fontSize="small" /></IconButton>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
            <Typography sx={{ fontSize: 11, color: '#94a3b8', mb: 1 }}>
              {t('edit.first_mpn_hint')}
            </Typography>
            {!addingMpn && (
              <Button startIcon={<AddIcon />} onClick={() => setAddingMpn(true)} sx={{ color: GREEN, mb: 4 }}>
                {t('edit.add_mpn')}
              </Button>
            )}

            {/* Suppliers Table */}
            <Section label={t('detail.section_suppliers')} />
            <Table size="small" sx={{ mb: 1 }}>
              <TableHead>
                <TableRow>
                  <TableCell>{t('detail.th_mpn_ref')}</TableCell>
                  <TableCell>{t('detail.th_supplier')}</TableCell>
                  <TableCell>{t('detail.th_code')}</TableCell>
                  <TableCell>{t('detail.th_price')}</TableCell>
                  <TableCell>{t('detail.th_currency')}</TableCell>
                  <TableCell align="right">Stock</TableCell>
                  <TableCell align="center" sx={{ width: 90 }}>{t('users.actions')}</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {suppliers.map(s => (
                  <TableRow key={s.id}>
                    {editingSupp === s.id ? (
                      <>
                        <TableCell sx={{ fontFamily: 'monospace', fontSize: 12 }}>{s.mpn_code}</TableCell>
                        <TableCell><TextField size="small" fullWidth value={suppForm.supplier_name}
                          onChange={e => setSuppForm(f => ({ ...f, supplier_name: e.target.value }))} /></TableCell>
                        <TableCell><TextField size="small" fullWidth value={suppForm.supplier_code}
                          onChange={e => setSuppForm(f => ({ ...f, supplier_code: e.target.value }))} /></TableCell>
                        <TableCell><TextField size="small" type="number" value={suppForm.price}
                          onChange={e => setSuppForm(f => ({ ...f, price: e.target.value }))} sx={{ width: 90 }} /></TableCell>
                        <TableCell>
                          <FormControl size="small" sx={{ minWidth: 70 }}>
                            <Select value={suppForm.currency} onChange={e => setSuppForm(f => ({ ...f, currency: e.target.value }))}>
                              {currencies.map(c => <MenuItem key={c.code} value={c.code}>{c.code}</MenuItem>)}
                              {!currencies.length && <MenuItem value="EUR">EUR</MenuItem>}
                            </Select>
                          </FormControl>
                        </TableCell>
                        <TableCell><TextField size="small" type="number" value={suppForm.stock}
                          onChange={e => setSuppForm(f => ({ ...f, stock: e.target.value }))} sx={{ width: 80 }} /></TableCell>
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
                        <TableCell>{s.price}</TableCell>
                        <TableCell sx={{ color: '#64748b' }}>{s.currency}</TableCell>
                        <TableCell align="right">{s.stock}</TableCell>
                        <TableCell align="center">
                          <IconButton size="small" color="info"
                            onClick={() => { setEditingSupp(s.id); setSuppForm({ supplier_name: s.supplier_name, supplier_code: s.supplier_code, price: s.price || '', stock: s.stock || '', currency: s.currency || 'EUR' }) }}>
                            <EditIcon fontSize="small" /></IconButton>
                          <IconButton size="small" color="error" onClick={() => handleDeleteSupp(s.id)}>
                            <DeleteIcon fontSize="small" /></IconButton>
                        </TableCell>
                      </>
                    )}
                  </TableRow>
                ))}
                {addingSupp && (
                  <TableRow>
                    <TableCell>
                      <FormControl size="small" fullWidth>
                        <Select value={newSupp.mpn_id} onChange={e => setNewSupp(f => ({ ...f, mpn_id: e.target.value }))} displayEmpty>
                          <MenuItem value="" disabled>{t('edit.mpn_select_ph')}</MenuItem>
                          {mpns.map(m => <MenuItem key={m.id} value={m.id}>{m.mpn_code}</MenuItem>)}
                        </Select>
                      </FormControl>
                    </TableCell>
                    <TableCell><TextField size="small" fullWidth placeholder={t('detail.th_supplier')}
                      value={newSupp.supplier_name} onChange={e => setNewSupp(f => ({ ...f, supplier_name: e.target.value }))} /></TableCell>
                    <TableCell><TextField size="small" fullWidth placeholder={t('detail.th_code')}
                      value={newSupp.supplier_code} onChange={e => setNewSupp(f => ({ ...f, supplier_code: e.target.value }))} /></TableCell>
                    <TableCell><TextField size="small" type="number" placeholder="0.00"
                      value={newSupp.price} onChange={e => setNewSupp(f => ({ ...f, price: e.target.value }))} sx={{ width: 90 }} /></TableCell>
                    <TableCell>
                      <FormControl size="small" sx={{ minWidth: 70 }}>
                        <Select value={newSupp.currency} onChange={e => setNewSupp(f => ({ ...f, currency: e.target.value }))}>
                          {currencies.map(c => <MenuItem key={c.code} value={c.code}>{c.code}</MenuItem>)}
                          {!currencies.length && <MenuItem value="EUR">EUR</MenuItem>}
                        </Select>
                      </FormControl>
                    </TableCell>
                    <TableCell><TextField size="small" type="number" placeholder="0"
                      value={newSupp.stock} onChange={e => setNewSupp(f => ({ ...f, stock: e.target.value }))} sx={{ width: 80 }} /></TableCell>
                    <TableCell align="center">
                      <IconButton size="small" color="success" onClick={handleAddSupp}><CheckIcon fontSize="small" /></IconButton>
                      <IconButton size="small" onClick={() => setAddingSupp(false)}><CloseIcon fontSize="small" /></IconButton>
                    </TableCell>
                  </TableRow>
                )}
                {!suppliers.length && !addingSupp && (
                  <TableRow><TableCell colSpan={7} sx={{ textAlign: 'center', py: 3, color: '#94a3b8' }}>{t('new.no_suppliers_yet')}</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
            {!addingSupp && (
              <Button startIcon={<AddIcon />} onClick={() => setAddingSupp(true)} sx={{ color: GREEN, mb: 3 }}>
                {t('edit.add_supplier')}
              </Button>
            )}

            <Divider sx={{ mb: 2 }} />
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1.5 }}>
              <Button variant="outlined" startIcon={<ArrowBackIcon />} onClick={() => navigate('/')}>
                {t('detail.back_to_list')}
              </Button>
              <Button variant="contained"
                sx={{ bgcolor: GREEN, '&:hover': { bgcolor: GREEN_HOVER } }}
                onClick={() => { showToast(t('new.toast_completed')); navigate(`/components/${createdId}`) }}>
                {t('new.complete')}
              </Button>
            </Box>
          </TabPanel>
        </CardContent>
      </Card>
    </>
  )
}
