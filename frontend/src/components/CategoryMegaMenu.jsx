import { useState, useMemo, useEffect } from 'react'
import { Box, Popover, TextField, Typography, IconButton, InputAdornment } from '@mui/material'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import CloseIcon from '@mui/icons-material/Close'
import SearchIcon from '@mui/icons-material/Search'
import AccountTreeIcon from '@mui/icons-material/AccountTree'
import { useT } from '../i18n'

/**
 * Menu a tendina a colonne multiple in cascata (stile DigiKey) per la
 * selezione di una categoria da un albero piatto.
 *
 * Props:
 *   categories : [{ id, name, path, depth, parent_id }]  (lista piatta, come /api/categories)
 *   value      : id categoria selezionata (o null)
 *   onChange   : (categoryObject | null) => void
 *   label      : etichetta sopra il campo (opzionale)
 *   placeholder: testo quando nulla è selezionato (opzionale)
 *   allowClear : mostra la X per deselezionare (default true)
 *   disabled   : disabilita il controllo
 */
const GREEN = '#059669'
const GREEN_SOFT = '#ecfdf5'

export default function CategoryMegaMenu({
  categories = [],
  value = null,
  onChange,
  label,
  placeholder,
  allowClear = true,
  disabled = false,
  componentCounts = null,   // { [categoryId]: n } — badge opzionale nelle colonne
}) {
  const t = useT()
  const [anchorEl, setAnchorEl] = useState(null)
  const [trail, setTrail] = useState([])   // catena di id aperti, un elemento per colonna
  const [query, setQuery] = useState('')

  // ── Indici derivati dalla lista piatta ──
  const { byId, childrenOf, roots } = useMemo(() => {
    const byId = new Map()
    const childrenOf = new Map()
    categories.forEach(c => byId.set(c.id, c))
    categories.forEach(c => {
      const key = c.parent_id ?? 'root'
      if (!childrenOf.has(key)) childrenOf.set(key, [])
      childrenOf.get(key).push(c)
    })
    for (const list of childrenOf.values()) {
      list.sort((a, b) => a.name.localeCompare(b.name))
    }
    return { byId, childrenOf, roots: childrenOf.get('root') || [] }
  }, [categories])

  const selected = value != null ? byId.get(value) : null

  // Catena di antenati della categoria selezionata (radice → foglia)
  const ancestorTrail = useMemo(() => {
    if (!selected) return []
    const chain = []
    let cur = selected
    while (cur) {
      chain.unshift(cur.id)
      cur = cur.parent_id ? byId.get(cur.parent_id) : null
    }
    return chain
  }, [selected, byId])

  // All'apertura riposiziono le colonne sulla selezione corrente
  useEffect(() => {
    if (anchorEl) { setTrail(ancestorTrail); setQuery('') }
  }, [anchorEl, ancestorTrail])

  // ── Colonne visibili: radici + figli di ogni elemento del trail ──
  const columns = useMemo(() => {
    const cols = [roots]
    for (const id of trail) {
      const kids = childrenOf.get(id)
      if (kids && kids.length) cols.push(kids)
      else break
    }
    return cols
  }, [roots, trail, childrenOf])

  // ── Modalità ricerca: lista piatta di path corrispondenti ──
  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return null
    return categories
      .filter(c => c.path.toLowerCase().includes(q))
      .slice(0, 200)
  }, [query, categories])

  const close = () => setAnchorEl(null)

  const pick = (cat) => { onChange?.(cat); close() }

  const hoverPath = trail.length ? byId.get(trail[trail.length - 1])?.path : null

  return (
    <Box>
      {/* Campo di apertura */}
      <Box
        onClick={e => !disabled && setAnchorEl(e.currentTarget)}
        sx={{
          display: 'flex', alignItems: 'stretch',
          border: '2px solid', borderColor: anchorEl ? GREEN : (selected ? GREEN : '#cbd5e1'),
          borderRadius: 2, overflow: 'hidden',
          bgcolor: disabled ? '#f8fafc' : '#fff',
          cursor: disabled ? 'default' : 'pointer',
          boxShadow: anchorEl ? '0 0 0 3px rgba(5,150,105,.15)' : 'none',
          transition: 'border-color .15s, box-shadow .15s',
          '&:hover': { borderColor: disabled ? '#cbd5e1' : GREEN },
        }}
      >
        {/* blocco etichetta colorato */}
        <Box sx={{
          display: 'flex', alignItems: 'center', gap: 0.8,
          px: 1.4, bgcolor: GREEN_SOFT, borderRight: '1px solid #d1fae5',
        }}>
          <AccountTreeIcon sx={{ fontSize: 18, color: GREEN }} />
          <Typography sx={{
            fontSize: 11, fontWeight: 700, color: GREEN, letterSpacing: '.05em',
            textTransform: 'uppercase', whiteSpace: 'nowrap',
          }}>
            {label || t('catmenu.label')}
          </Typography>
        </Box>

        {/* path selezionato */}
        <Box sx={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 1, px: 1.4, py: 1.1 }}>
          <Typography noWrap sx={{
            flex: 1, fontSize: 13.5,
            fontWeight: selected ? 600 : 400,
            color: selected ? '#0f172a' : '#94a3b8',
          }}>
            {selected ? selected.path : (placeholder || t('catmenu.placeholder'))}
          </Typography>
          {selected && allowClear && !disabled && (
            <IconButton size="small" onClick={e => { e.stopPropagation(); onChange?.(null) }}>
              <CloseIcon sx={{ fontSize: 15 }} />
            </IconButton>
          )}
          <ExpandMoreIcon sx={{
            fontSize: 21, color: GREEN,
            transform: anchorEl ? 'rotate(180deg)' : 'none', transition: 'transform .18s',
          }} />
        </Box>
      </Box>

      <Popover
        open={Boolean(anchorEl)}
        anchorEl={anchorEl}
        onClose={close}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        transformOrigin={{ vertical: 'top', horizontal: 'left' }}
        slotProps={{
          paper: {
            sx: {
              mt: 0.5, borderRadius: 2, overflow: 'hidden',
              border: '1px solid #e2e8f0', boxShadow: '0 12px 32px rgba(15,23,42,.14)',
              maxWidth: '92vw',
            },
          },
        }}
      >
        {/* Barra di ricerca */}
        <Box sx={{ p: 1, borderBottom: '1px solid #e2e8f0', bgcolor: '#f8fafc' }}>
          <TextField
            autoFocus size="small" fullWidth
            placeholder={t('catmenu.search')}
            value={query}
            onChange={e => setQuery(e.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon sx={{ fontSize: 17, color: '#94a3b8' }} />
                </InputAdornment>
              ),
              sx: { fontSize: 13, bgcolor: '#fff' },
            }}
          />
        </Box>

        {searchResults ? (
          /* ── Risultati ricerca: colonna singola ── */
          <Box sx={{ width: 460, maxWidth: '92vw', maxHeight: 420, overflowY: 'auto', py: 0.5 }}>
            {searchResults.length === 0 ? (
              <Typography sx={{ fontSize: 13, color: '#94a3b8', px: 2, py: 2 }}>
                {t('catmenu.no_results')}
              </Typography>
            ) : searchResults.map(c => (
              <Box key={c.id} onClick={() => pick(c)}
                sx={{
                  px: 2, py: 0.8, cursor: 'pointer', fontSize: 13,
                  color: c.id === value ? '#1d4ed8' : '#334155',
                  '&:hover': { bgcolor: '#eff6ff', color: '#1d4ed8' },
                }}>
                <span style={{ color: '#94a3b8' }}>
                  {c.path.includes('/') ? c.path.slice(0, c.path.lastIndexOf('/') + 1) : ''}
                </span>
                <span style={{ fontWeight: 500 }}>{c.name}</span>
              </Box>
            ))}
          </Box>
        ) : (
          <>
            {/* ── Colonne in cascata ── */}
            <Box sx={{ display: 'flex', maxWidth: '92vw', overflowX: 'auto' }}>
              {columns.map((items, colIdx) => (
                <Box key={colIdx}
                  sx={{
                    width: 270, flexShrink: 0, maxHeight: 420, overflowY: 'auto',
                    borderRight: colIdx < columns.length - 1 ? '1px solid #e2e8f0' : 'none',
                    py: 0.5,
                  }}>
                  {/* "Tutti" = seleziona il nodo padre della colonna */}
                  {colIdx > 0 && (() => {
                    const parent = byId.get(trail[colIdx - 1])
                    if (!parent) return null
                    return (
                      <Box onClick={() => pick(parent)}
                        sx={{
                          px: 2, py: 0.8, cursor: 'pointer', fontSize: 12.5,
                          color: parent.id === value ? '#1d4ed8' : '#0284c7',
                          fontWeight: 500, borderBottom: '1px solid #f1f5f9', mb: 0.5,
                          '&:hover': { bgcolor: '#eff6ff' },
                        }}>
                        {t('catmenu.all_of', { name: parent.name })}
                      </Box>
                    )
                  })()}

                  {items.map(c => {
                    const hasKids = (childrenOf.get(c.id) || []).length > 0
                    const active = trail[colIdx] === c.id
                    const isSel = c.id === value
                    return (
                      <Box key={c.id}
                        onMouseEnter={() => setTrail([...trail.slice(0, colIdx), c.id])}
                        onClick={() => { hasKids ? setTrail([...trail.slice(0, colIdx), c.id]) : pick(c) }}
                        onDoubleClick={() => pick(c)}
                        sx={{
                          display: 'flex', alignItems: 'center', gap: 1,
                          px: 2, py: 0.8, cursor: 'pointer', fontSize: 13,
                          borderLeft: '3px solid',
                          borderLeftColor: active ? '#1d4ed8' : 'transparent',
                          bgcolor: active ? '#eff6ff' : 'transparent',
                          color: active || isSel ? '#1d4ed8' : '#334155',
                          fontWeight: isSel ? 600 : 400,
                          '&:hover': { bgcolor: '#eff6ff', color: '#1d4ed8' },
                        }}>
                        <Typography noWrap sx={{ flex: 1, fontSize: 13, fontWeight: 'inherit' }}>
                          {c.name}
                        </Typography>
                        {componentCounts?.[c.id] > 0 && (
                          <Box component="span" sx={{
                            fontSize: 10.5, fontWeight: 700, color: '#64748b',
                            bgcolor: '#e2e8f0', borderRadius: 5, px: 0.8, py: '1px',
                          }}>{componentCounts[c.id]}</Box>
                        )}
                        {hasKids && <ChevronRightIcon sx={{ fontSize: 17, color: '#94a3b8' }} />}
                      </Box>
                    )
                  })}
                </Box>
              ))}
            </Box>

            {/* Path corrente in fondo */}
            <Box sx={{
              borderTop: '1px solid #e2e8f0', bgcolor: '#f8fafc',
              px: 2, py: 0.9, display: 'flex', alignItems: 'center', gap: 1,
            }}>
              <Typography noWrap sx={{ fontSize: 12, color: '#64748b', flex: 1 }}>
                {hoverPath || '—'}
              </Typography>
              <Typography sx={{ fontSize: 11, color: '#94a3b8', whiteSpace: 'nowrap' }}>
                {t('catmenu.hint')}
              </Typography>
            </Box>
          </>
        )}
      </Popover>
    </Box>
  )
}
