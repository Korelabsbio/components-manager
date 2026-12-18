import { useState, useEffect, useMemo, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Card, CardContent, Typography, Button, TextField, Table, TableHead,
  TableRow, TableCell, TableBody, TableSortLabel, TablePagination,
  TableContainer, Chip, Box, InputAdornment, IconButton, Tooltip,
  Collapse, Checkbox, CircularProgress,
} from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import SearchIcon from '@mui/icons-material/Search'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import ClearIcon from '@mui/icons-material/Clear'
import TuneIcon from '@mui/icons-material/Tune'
import DeleteForeverIcon from '@mui/icons-material/DeleteForever'
import CategoryMegaMenu from '../components/CategoryMegaMenu'
import DeleteCategoryDialog from '../components/DeleteCategoryDialog'
import { api } from '../api'
import { useT } from '../i18n'

// labelKey = etichetta traducibile; label = token tecnico lasciato letterale
const COLUMNS = [
  { id: 'id', label: 'ID', minWidth: 60 },
  { id: 'category_path', labelKey: 'col.category', minWidth: 180 },
  { id: 'description', labelKey: 'col.description', minWidth: 250 },
  { id: 'mpn', label: 'MPN', minWidth: 160 },
  { id: 'manufacturer', labelKey: 'col.manufacturer', minWidth: 150 },
  { id: 'symbol', label: 'Symbol', minWidth: 180 },
  { id: 'footprint', label: 'Footprint', minWidth: 220 },
]

function descendingComparator(a, b, orderBy) {
  // Colonne numeriche (ID): confronto numerico, altrimenti "9" verrebbe dopo "1000"
  if (typeof a[orderBy] === 'number' && typeof b[orderBy] === 'number') {
    return b[orderBy] - a[orderBy]
  }
  const valA = (a[orderBy] || '').toString().toLowerCase()
  const valB = (b[orderBy] || '').toString().toLowerCase()
  if (valB < valA) return -1
  if (valB > valA) return 1
  return 0
}
function getComparator(order, orderBy) {
  return order === 'desc'
    ? (a, b) => descendingComparator(a, b, orderBy)
    : (a, b) => -descendingComparator(a, b, orderBy)
}

function FilterColumn({ title, values, selected, onToggle }) {
  const t = useT()
  const [search, setSearch] = useState('')
  const filtered = search
    ? values.filter(v => v.value.toLowerCase().includes(search.toLowerCase()))
    : values
  const anySelected = Object.values(selected).some(Boolean)

  return (
    <Box sx={{
      minWidth: 160, maxWidth: 220, flex: '1 1 160px',
      border: '1px solid #e2e8f0', borderRadius: 2, overflow: 'hidden',
      display: 'flex', flexDirection: 'column', maxHeight: 240,
    }}>
      <Box sx={{ px: 1.5, py: 1, bgcolor: '#f8fafc', borderBottom: '1px solid #e2e8f0',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography sx={{ fontSize: 12, fontWeight: 600, color: '#334155' }}>{title}</Typography>
        {anySelected && (
          <Chip label={t('list.filter_badge')} size="small"
            sx={{ height: 16, fontSize: 9, bgcolor: '#dbeafe', color: '#2563eb' }}
            onDelete={() => values.forEach(v => { if (selected[v.value]) onToggle(title, v.value) })} />
        )}
      </Box>
      {values.length > 6 && (
        <Box sx={{ px: 1, py: 0.5, borderBottom: '1px solid #f1f5f9' }}>
          <TextField size="small" fullWidth placeholder={t('list.search_short')}
            value={search} onChange={e => setSearch(e.target.value)}
            slotProps={{
              input: {
                startAdornment: <InputAdornment position="start"><SearchIcon sx={{ fontSize: 14, color: '#cbd5e1' }} /></InputAdornment>,
                sx: { fontSize: 11, py: 0 },
              },
            }}
            sx={{ '& .MuiOutlinedInput-root': { height: 28 } }} />
        </Box>
      )}
      <Box sx={{ flex: 1, overflow: 'auto', px: 0.5, py: 0.5 }}>
        {filtered.map(v => (
          <Box key={v.value}
            onClick={() => onToggle(title, v.value)}
            sx={{
              display: 'flex', alignItems: 'center', gap: 0.5, px: 1, py: 0.3,
              cursor: 'pointer', borderRadius: 1,
              bgcolor: selected[v.value] ? '#eff6ff' : 'transparent',
              '&:hover': { bgcolor: selected[v.value] ? '#dbeafe' : '#f8fafc' },
            }}>
            <Checkbox size="small" checked={!!selected[v.value]}
              sx={{ p: 0, '& .MuiSvgIcon-root': { fontSize: 16 } }} />
            <Typography sx={{
              fontSize: 12, flex: 1, color: selected[v.value] ? '#1e40af' : '#334155',
              fontWeight: selected[v.value] ? 600 : 400,
              whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
            }}>{v.value}</Typography>
            <Typography sx={{ fontSize: 10, color: '#94a3b8' }}>{v.count}</Typography>
          </Box>
        ))}
        {!filtered.length && (
          <Typography sx={{ fontSize: 11, color: '#94a3b8', textAlign: 'center', py: 1 }}>{t('list.no_values')}</Typography>
        )}
      </Box>
    </Box>
  )
}


export default function ListPage({ onCategoryChange, user, showToast }) {
  const navigate = useNavigate()
  const t = useT()
  const [components, setComponents] = useState([])
  const [allComponents, setAllComponents] = useState([])
  const [categories, setCategories] = useState([])
  const [q, setQ] = useState('')
  const [loading, setLoading] = useState(true)
  const [filterLoading, setFilterLoading] = useState(false)

  const [selectedCatId, setSelectedCatId] = useState(null)
  const [selectedCatPath, setSelectedCatPath] = useState('')
  const [deleteCatOpen, setDeleteCatOpen] = useState(false)

  const [filtersData, setFiltersData] = useState(null)
  const [filtersLoading, setFiltersLoading] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(true)
  const [activeFilters, setActiveFilters] = useState({})

  const [order, setOrder] = useState('asc')
  const [orderBy, setOrderBy] = useState('description')
  const [page, setPage] = useState(0)
  const [rowsPerPage, setRowsPerPage] = useState(25)

  const isReadonly = user?.role === 'readonly'
  const isAdmin = user?.role === 'admin'

  // Initial load
  const load = async () => {
    setLoading(true)
    try {
      const [comps, cats] = await Promise.all([api.getComponents(), api.getCategories()])
      setAllComponents(comps)
      setComponents(comps)
      setCategories(cats)
    } catch (e) { console.error(e) }
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  // Load filter options when category changes
  useEffect(() => {
    if (selectedCatId) {
      setFiltersLoading(true)
      api.getCategoryFilters(selectedCatId)
        .then(data => { setFiltersData(data); setActiveFilters({}) })
        .catch(() => setFiltersData(null))
        .finally(() => setFiltersLoading(false))
    } else {
      setFiltersData(null)
      setActiveFilters({})
    }
  }, [selectedCatId])

  // Check if any field filters are active
  const hasActiveFieldFilters = useMemo(() => {
    return Object.values(activeFilters).some(fv => Object.values(fv).some(Boolean))
  }, [activeFilters])

  // Reload components when filters change
  useEffect(() => {
    if (!hasActiveFieldFilters) {
      // No field filters — use client-side filtering
      let filtered = allComponents
      if (selectedCatPath) {
        filtered = filtered.filter(c =>
          c.category_path === selectedCatPath || c.category_path?.startsWith(selectedCatPath + '/')
        )
      }
      if (q) {
        const s = q.toLowerCase()
        filtered = filtered.filter(c =>
          c.description?.toLowerCase().includes(s) ||
          c.mpn?.toLowerCase().includes(s) ||
          c.manufacturer?.toLowerCase().includes(s) ||
          c.category_path?.toLowerCase().includes(s)
        )
      }
      setComponents(filtered)
      setPage(0)
    } else {
      // Has field filters — use server-side filtering
      setFilterLoading(true)
      const fieldFilters = []
      const manufacturers = []

      Object.entries(activeFilters).forEach(([filterName, values]) => {
        const selectedValues = Object.entries(values).filter(([, v]) => v).map(([k]) => k)
        if (selectedValues.length > 0) {
          if (filterName === 'Manufacturer') {
            manufacturers.push(...selectedValues)
          } else {
            fieldFilters.push({ field_name: filterName, values: selectedValues })
          }
        }
      })

      api.getFilteredComponents({
        category_id: selectedCatId,
        q: q || null,
        manufacturer: manufacturers.length > 0 ? manufacturers : null,
        field_filters: fieldFilters.length > 0 ? fieldFilters : null,
      })
        .then(rows => { setComponents(rows); setPage(0) })
        .catch(e => console.error(e))
        .finally(() => setFilterLoading(false))
    }
  }, [selectedCatPath, q, allComponents, activeFilters, hasActiveFieldFilters, selectedCatId])

  const componentCounts = useMemo(() => {
    const counts = {}
    allComponents.forEach(c => {
      categories.forEach(cat => {
        if (c.category_path === cat.path || c.category_path?.startsWith(cat.path + '/'))
          counts[cat.id] = (counts[cat.id] || 0) + 1
      })
    })
    return counts
  }, [allComponents, categories])

  // Selezione dal menu a tendina: esplicita (null = tutte le categorie)
  const handleMenuCategory = (cat) => {
    if (!cat) {
      setSelectedCatId(null); setSelectedCatPath(''); onCategoryChange?.(null, '')
    } else {
      setSelectedCatId(cat.id); setSelectedCatPath(cat.path); onCategoryChange?.(cat.id, cat.path)
    }
  }
  const handleFilterToggle = (filterName, value) => {
    setActiveFilters(prev => {
      const current = prev[filterName] || {}
      return { ...prev, [filterName]: { ...current, [value]: !current[value] } }
    })
  }
  const clearAllFilters = () => setActiveFilters({})
  const activeFilterCount = Object.values(activeFilters).reduce(
    (total, fv) => total + Object.values(fv).filter(Boolean).length, 0
  )
  const handleSort = (columnId) => {
    const isAsc = orderBy === columnId && order === 'asc'
    setOrder(isAsc ? 'desc' : 'asc'); setOrderBy(columnId)
  }

  const sorted = useMemo(() => [...components].sort(getComparator(order, orderBy)), [components, order, orderBy])
  const paginated = useMemo(
    () => sorted.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage),
    [sorted, page, rowsPerPage]
  )

  return (
    <Box sx={{ height: 'calc(100vh - 80px)' }}>
      {/* Main */}
      <Card sx={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <CardContent sx={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', pb: '8px !important' }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2, flexWrap: 'wrap', gap: 1 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <Typography variant="h6" fontWeight={600}>{t('nav.components')}</Typography>
              {filterLoading && <CircularProgress size={18} sx={{ ml: 1 }} />}
            </Box>
            {!isReadonly && (
              <Button variant="contained" color="secondary" startIcon={<AddIcon />} sx={{ color: '#fff' }}
                onClick={() => navigate('/components/new')}>{t('list.new_component')}</Button>
            )}
          </Box>

          <Box sx={{ mb: 2, display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
            <Box sx={{ width: 380, flexShrink: 0 }}>
              <CategoryMegaMenu
                categories={categories}
                value={selectedCatId}
                placeholder={t('list.all_categories')}
                componentCounts={componentCounts}
                onChange={handleMenuCategory}
              />
            </Box>
            {isAdmin && selectedCatId && (
              <Tooltip title={t('catdel.button')}>
                <IconButton onClick={() => setDeleteCatOpen(true)}
                  sx={{ border: '1px solid #fecaca', color: '#dc2626', borderRadius: 2,
                    '&:hover': { bgcolor: '#fef2f2', borderColor: '#dc2626' } }}>
                  <DeleteForeverIcon sx={{ fontSize: 20 }} />
                </IconButton>
              </Tooltip>
            )}
            <TextField size="small" sx={{ flex: 1, minWidth: 240 }} value={q} onChange={e => setQ(e.target.value)}
              placeholder={t('list.search_placeholder')}
              slotProps={{ input: {
                startAdornment: <InputAdornment position="start"><SearchIcon sx={{ fontSize: 18, color: '#94a3b8' }} /></InputAdornment>,
                endAdornment: q && <InputAdornment position="end"><IconButton size="small" onClick={() => setQ('')}><ClearIcon sx={{ fontSize: 16 }} /></IconButton></InputAdornment>,
              } }} />
          </Box>

          {/* Field Filters */}
          {selectedCatId && filtersData && (
            <Box sx={{ mb: 2 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1, cursor: 'pointer' }}
                onClick={() => setFiltersOpen(!filtersOpen)}>
                <TuneIcon sx={{ fontSize: 18, color: '#64748b' }} />
                <Typography sx={{ fontSize: 13, fontWeight: 600, color: '#334155' }}>{t('list.param_filters')}</Typography>
                {activeFilterCount > 0 && (
                  <Chip label={t('list.filters_active', { n: activeFilterCount })} size="small"
                    sx={{ height: 18, fontSize: 10, bgcolor: '#dbeafe', color: '#2563eb', fontWeight: 600 }}
                    onDelete={(e) => { e.stopPropagation(); clearAllFilters() }} />
                )}
                {filtersOpen ? <ExpandMoreIcon sx={{ fontSize: 18, color: '#94a3b8' }} /> : <ChevronRightIcon sx={{ fontSize: 18, color: '#94a3b8' }} />}
              </Box>
              <Collapse in={filtersOpen}>
                {filtersLoading ? (
                  <Box sx={{ display: 'flex', justifyContent: 'center', py: 2 }}><CircularProgress size={24} /></Box>
                ) : (
                  <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'nowrap', overflow: 'auto', pb: 1 }}>
                    {filtersData.manufacturers?.length > 0 && (
                      <FilterColumn title="Manufacturer" values={filtersData.manufacturers}
                        selected={activeFilters["Manufacturer"] || {}} onToggle={handleFilterToggle} />
                    )}
                    {Object.entries(filtersData.fields || {}).map(([fieldName, values]) => (
                      <FilterColumn key={fieldName} title={fieldName} values={values}
                        selected={activeFilters[fieldName] || {}} onToggle={handleFilterToggle} />
                    ))}
                  </Box>
                )}
              </Collapse>
            </Box>
          )}

          {/* Table */}
          <TableContainer sx={{ flex: 1, overflow: 'auto' }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  {COLUMNS.map(col => (
                    <TableCell key={col.id} sortDirection={orderBy === col.id ? order : false}
                      sx={{ minWidth: col.minWidth, whiteSpace: 'nowrap', bgcolor: '#f8fafc' }}>
                      <TableSortLabel active={orderBy === col.id} direction={orderBy === col.id ? order : 'asc'}
                        onClick={() => handleSort(col.id)}>{col.labelKey ? t(col.labelKey) : col.label}</TableSortLabel>
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {paginated.map(c => (
                  <TableRow key={c.id} hover sx={{ cursor: 'pointer', '&:hover': { bgcolor: '#eff6ff' } }}
                    onClick={() => navigate(`/components/${c.id}`)}>
                    <TableCell sx={{ color: '#94a3b8', fontFamily: 'monospace', fontSize: 12 }}>{c.id}</TableCell>
                    <TableCell><Chip label={c.category_path} size="small" variant="outlined" sx={{ fontSize: 11 }} /></TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>{c.description}</TableCell>
                    <TableCell sx={{ fontFamily: 'monospace', fontSize: 12 }}>{c.mpn || '—'}</TableCell>
                    <TableCell sx={{ color: '#64748b' }}>{c.manufacturer || '—'}</TableCell>
                    <TableCell sx={{ fontFamily: 'monospace', fontSize: 11, color: '#94a3b8' }}>{c.symbol || '—'}</TableCell>
                    <TableCell sx={{ fontFamily: 'monospace', fontSize: 11, color: '#94a3b8' }}>{c.footprint || '—'}</TableCell>
                  </TableRow>
                ))}
                {!loading && !filterLoading && !components.length && (
                  <TableRow>
                    <TableCell colSpan={7} sx={{ textAlign: 'center', py: 5, color: '#94a3b8' }}>
                      {t('list.no_components')}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>

          <TablePagination component="div" count={sorted.length} page={page}
            onPageChange={(_, p) => setPage(p)} rowsPerPage={rowsPerPage}
            onRowsPerPageChange={e => { setRowsPerPage(parseInt(e.target.value, 10)); setPage(0) }}
            rowsPerPageOptions={[10, 25, 50, 100]}
            labelRowsPerPage={t('list.rows_per_page')}
            labelDisplayedRows={({ from, to, count }) => t('list.displayed_rows', { from, to, count })}
            sx={{ flexShrink: 0, '& .MuiTablePagination-selectLabel, & .MuiTablePagination-displayedRows': { fontSize: 13 } }} />
        </CardContent>
      </Card>

      <DeleteCategoryDialog
        open={deleteCatOpen}
        categoryId={selectedCatId}
        onClose={() => setDeleteCatOpen(false)}
        onDeleted={(res) => {
          setSelectedCatId(null); setSelectedCatPath(''); onCategoryChange?.(null, '')
          showToast?.(res.message || t('catdel.done'), 'success')
          load()
        }}
      />
    </Box>
  )
}