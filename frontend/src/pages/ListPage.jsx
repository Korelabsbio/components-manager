import { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Card, CardContent, Typography, Button, TextField, Table, TableHead,
  TableRow, TableCell, TableBody, TableSortLabel, TablePagination,
  TableContainer, Chip, Box, InputAdornment, IconButton, Tooltip,
  Drawer, Collapse, Badge,
} from '@mui/material'
import AddIcon from '@mui/icons-material/Add'
import SearchIcon from '@mui/icons-material/Search'
import AccountTreeIcon from '@mui/icons-material/AccountTree'
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import FolderIcon from '@mui/icons-material/Folder'
import FolderOpenIcon from '@mui/icons-material/FolderOpen'
import CategoryIcon from '@mui/icons-material/Category'
import ClearIcon from '@mui/icons-material/Clear'
import { api } from '../api'

const COLUMNS = [
  { id: 'id', label: 'ID', minWidth: 60 },
  { id: 'category_path', label: 'Categoria', minWidth: 180 },
  { id: 'description', label: 'Descrizione', minWidth: 250 },
  { id: 'mpn', label: 'MPN', minWidth: 160 },
  { id: 'manufacturer', label: 'Produttore', minWidth: 150 },
  { id: 'symbol', label: 'Symbol', minWidth: 180 },
  { id: 'footprint', label: 'Footprint', minWidth: 220 },
]

function descendingComparator(a, b, orderBy) {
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

/* ── Build tree from flat categories ── */
function buildTree(categories) {
  const map = {}
  const roots = []
  // Init nodes
  categories.forEach(c => {
    map[c.id] = { ...c, children: [] }
  })
  // Link parent-child
  categories.forEach(c => {
    if (c.parent_id && map[c.parent_id]) {
      map[c.parent_id].children.push(map[c.id])
    } else {
      roots.push(map[c.id])
    }
  })
  return roots
}

/* ── Category tree node ── */
function TreeNode({ node, depth, selectedId, onSelect, expanded, onToggle, componentCounts }) {
  const hasChildren = node.children && node.children.length > 0
  const isExpanded = expanded[node.id]
  const isSelected = selectedId === node.id
  const count = componentCounts[node.id] || 0

  return (
    <>
      <Box
        onClick={() => onSelect(node.id, node.path)}
        sx={{
          display: 'flex', alignItems: 'center', gap: 0.5,
          pl: 1 + depth * 2, pr: 1, py: 0.6,
          cursor: 'pointer', borderRadius: 1,
          bgcolor: isSelected ? '#e0f2fe' : 'transparent',
          '&:hover': { bgcolor: isSelected ? '#e0f2fe' : '#f1f5f9' },
          transition: 'background-color 0.15s',
        }}
      >
        {/* Expand/collapse toggle */}
        {hasChildren ? (
          <IconButton size="small" sx={{ p: 0.25 }}
            onClick={(e) => { e.stopPropagation(); onToggle(node.id) }}>
            {isExpanded
              ? <ExpandMoreIcon sx={{ fontSize: 18, color: '#64748b' }} />
              : <ChevronRightIcon sx={{ fontSize: 18, color: '#64748b' }} />}
          </IconButton>
        ) : (
          <Box sx={{ width: 26 }} />
        )}

        {/* Icon */}
        {hasChildren
          ? (isExpanded
            ? <FolderOpenIcon sx={{ fontSize: 16, color: '#f59e0b' }} />
            : <FolderIcon sx={{ fontSize: 16, color: '#f59e0b' }} />)
          : <CategoryIcon sx={{ fontSize: 14, color: '#94a3b8' }} />
        }

        {/* Name */}
        <Typography sx={{
          fontSize: 13, flex: 1, ml: 0.5,
          fontWeight: isSelected ? 600 : depth === 0 ? 500 : 400,
          color: isSelected ? '#0369a1' : '#334155',
          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
        }}>
          {node.name}
        </Typography>

        {/* Count badge */}
        {count > 0 && (
          <Chip label={count} size="small"
            sx={{ height: 18, fontSize: 10, fontWeight: 600, minWidth: 24,
              bgcolor: isSelected ? '#0369a1' : '#e2e8f0',
              color: isSelected ? '#fff' : '#64748b',
            }} />
        )}
      </Box>

      {/* Children */}
      {hasChildren && (
        <Collapse in={isExpanded}>
          {node.children.map(child => (
            <TreeNode key={child.id} node={child} depth={depth + 1}
              selectedId={selectedId} onSelect={onSelect}
              expanded={expanded} onToggle={onToggle}
              componentCounts={componentCounts} />
          ))}
        </Collapse>
      )}
    </>
  )
}

const SIDEBAR_WIDTH = 280

export default function ListPage({ onCategoryChange }) {
  const navigate = useNavigate()
  const [components, setComponents] = useState([])
  const [allComponents, setAllComponents] = useState([])
  const [categories, setCategories] = useState([])
  const [q, setQ] = useState('')
  const [loading, setLoading] = useState(true)

  // Sidebar
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [selectedCatId, setSelectedCatId] = useState(null)
  const [selectedCatPath, setSelectedCatPath] = useState('')
  const [expanded, setExpanded] = useState({})
  const [catSearch, setCatSearch] = useState('')

  // Sort
  const [order, setOrder] = useState('asc')
  const [orderBy, setOrderBy] = useState('description')

  // Pagination
  const [page, setPage] = useState(0)
  const [rowsPerPage, setRowsPerPage] = useState(25)

  const load = async () => {
    setLoading(true)
    try {
      const [comps, cats] = await Promise.all([
        api.getComponents(),
        api.getCategories(),
      ])
      setAllComponents(comps)
      setComponents(comps)
      setCategories(cats)
      // Auto-expand first level
      const rootExpand = {}
      cats.filter(c => c.depth === 0).forEach(c => { rootExpand[c.id] = true })
      setExpanded(rootExpand)
    } catch (e) { console.error(e) }
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  // Filter components when category or search changes
  useEffect(() => {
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
  }, [selectedCatPath, q, allComponents])

  // Component counts per category
  const componentCounts = useMemo(() => {
    const counts = {}
    allComponents.forEach(c => {
      // Count for exact category and all parents
      categories.forEach(cat => {
        if (c.category_path === cat.path || c.category_path?.startsWith(cat.path + '/')) {
          counts[cat.id] = (counts[cat.id] || 0) + 1
        }
      })
    })
    return counts
  }, [allComponents, categories])

  // Build tree
  const tree = useMemo(() => buildTree(categories), [categories])

  // Filter tree by search
  const filteredTree = useMemo(() => {
    if (!catSearch.trim()) return tree
    const s = catSearch.toLowerCase()
    const matchIds = new Set()
    // Find matching categories and all their ancestors
    categories.forEach(c => {
      if (c.name.toLowerCase().includes(s) || c.path.toLowerCase().includes(s)) {
        matchIds.add(c.id)
        // Add all ancestors
        let parentId = c.parent_id
        while (parentId) {
          matchIds.add(parentId)
          const parent = categories.find(x => x.id === parentId)
          parentId = parent?.parent_id
        }
      }
    })
    function filterNodes(nodes) {
      return nodes.filter(n => matchIds.has(n.id)).map(n => ({
        ...n,
        children: filterNodes(n.children),
      }))
    }
    return filterNodes(tree)
  }, [tree, catSearch, categories])

  const handleToggle = (id) => {
    setExpanded(prev => ({ ...prev, [id]: !prev[id] }))
  }

  const handleSelectCategory = (id, path) => {
    if (selectedCatId === id) {
      // Deselect
      setSelectedCatId(null)
      setSelectedCatPath('')
      onCategoryChange?.(null, '')
    } else {
      setSelectedCatId(id)
      setSelectedCatPath(path)
      onCategoryChange?.(id, path)
      // Auto-expand
      setExpanded(prev => ({ ...prev, [id]: true }))
    }
  }

  const handleSort = (columnId) => {
    const isAsc = orderBy === columnId && order === 'asc'
    setOrder(isAsc ? 'desc' : 'asc')
    setOrderBy(columnId)
  }

  const sorted = useMemo(
    () => [...components].sort(getComparator(order, orderBy)),
    [components, order, orderBy]
  )
  const paginated = useMemo(
    () => sorted.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage),
    [sorted, page, rowsPerPage]
  )

  // Expand all / collapse all
  const expandAll = () => {
    const all = {}
    categories.forEach(c => { all[c.id] = true })
    setExpanded(all)
  }
  const collapseAll = () => setExpanded({})

  return (
    <Box sx={{ display: 'flex', gap: 2, height: 'calc(100vh - 80px)' }}>
      {/* ── Sidebar: Category Tree ── */}
      <Collapse in={sidebarOpen} orientation="horizontal" sx={{ flexShrink: 0 }}>
        <Card sx={{ width: SIDEBAR_WIDTH, height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          {/* Header */}
          <Box sx={{ px: 2, py: 1.5, borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <AccountTreeIcon sx={{ fontSize: 18, color: '#059669' }} />
              <Typography sx={{ fontSize: 14, fontWeight: 600 }}>Categorie</Typography>
            </Box>
            <IconButton size="small" onClick={() => setSidebarOpen(false)}>
              <ChevronLeftIcon sx={{ fontSize: 18 }} />
            </IconButton>
          </Box>

          {/* Search */}
          <Box sx={{ px: 1.5, py: 1, borderBottom: '1px solid #f1f5f9' }}>
            <TextField size="small" fullWidth placeholder="Cerca categoria..."
              value={catSearch} onChange={e => setCatSearch(e.target.value)}
              InputProps={{
                startAdornment: <InputAdornment position="start"><SearchIcon sx={{ fontSize: 16, color: '#94a3b8' }} /></InputAdornment>,
                endAdornment: catSearch && (
                  <InputAdornment position="end">
                    <IconButton size="small" onClick={() => setCatSearch('')}><ClearIcon sx={{ fontSize: 14 }} /></IconButton>
                  </InputAdornment>
                ),
                sx: { fontSize: 12 },
              }}
              sx={{ '& .MuiOutlinedInput-root': { borderRadius: 2 } }}
            />
          </Box>

          {/* Toolbar */}
          <Box sx={{ px: 1.5, py: 0.5, borderBottom: '1px solid #f1f5f9', display: 'flex', gap: 0.5 }}>
            <Button size="small" onClick={expandAll} sx={{ fontSize: 11, color: '#64748b', textTransform: 'none', minWidth: 0, px: 1 }}>
              Espandi
            </Button>
            <Button size="small" onClick={collapseAll} sx={{ fontSize: 11, color: '#64748b', textTransform: 'none', minWidth: 0, px: 1 }}>
              Comprimi
            </Button>
            {selectedCatId && (
              <Button size="small" onClick={() => { setSelectedCatId(null); setSelectedCatPath(''); onCategoryChange?.(null, '') }}
                sx={{ fontSize: 11, color: '#dc2626', textTransform: 'none', minWidth: 0, px: 1, ml: 'auto' }}>
                Deseleziona
              </Button>
            )}
          </Box>

          {/* Tree */}
          <Box sx={{ flex: 1, overflow: 'auto', py: 0.5 }}>
            {/* All components option */}
            <Box
              onClick={() => { setSelectedCatId(null); setSelectedCatPath(''); onCategoryChange?.(null, '') }}
              sx={{
                display: 'flex', alignItems: 'center', gap: 1,
                pl: 1.5, pr: 1, py: 0.75, cursor: 'pointer', borderRadius: 1, mx: 0.5,
                bgcolor: !selectedCatId ? '#e0f2fe' : 'transparent',
                '&:hover': { bgcolor: !selectedCatId ? '#e0f2fe' : '#f1f5f9' },
              }}
            >
              <FolderOpenIcon sx={{ fontSize: 16, color: '#059669' }} />
              <Typography sx={{ fontSize: 13, fontWeight: !selectedCatId ? 600 : 500, color: !selectedCatId ? '#0369a1' : '#334155' }}>
                Tutte le categorie
              </Typography>
              <Chip label={allComponents.length} size="small"
                sx={{ height: 18, fontSize: 10, fontWeight: 600, ml: 'auto',
                  bgcolor: !selectedCatId ? '#0369a1' : '#e2e8f0',
                  color: !selectedCatId ? '#fff' : '#64748b',
                }} />
            </Box>

            {filteredTree.map(node => (
              <TreeNode key={node.id} node={node} depth={0}
                selectedId={selectedCatId} onSelect={handleSelectCategory}
                expanded={expanded} onToggle={handleToggle}
                componentCounts={componentCounts} />
            ))}
          </Box>
        </Card>
      </Collapse>

      {/* ── Main content ── */}
      <Card sx={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        <CardContent sx={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden', pb: '8px !important' }}>
          {/* Header */}
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2, flexWrap: 'wrap', gap: 1 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              {!sidebarOpen && (
                <Tooltip title="Mostra categorie">
                  <IconButton size="small" onClick={() => setSidebarOpen(true)}
                    sx={{ border: '1px solid #e2e8f0' }}>
                    <AccountTreeIcon sx={{ fontSize: 18, color: '#059669' }} />
                  </IconButton>
                </Tooltip>
              )}
              <Typography variant="h6" fontWeight={600}>Componenti</Typography>
              {selectedCatPath && (
                <Chip label={selectedCatPath} size="small" color="info" variant="outlined"
                  onDelete={() => { setSelectedCatId(null); setSelectedCatPath(''); onCategoryChange?.(null, '') }}
                  sx={{ fontSize: 12 }} />
              )}
            </Box>
            <Button variant="contained" color="secondary" startIcon={<AddIcon />}
              sx={{ color: '#fff' }} onClick={() => navigate('/components/new')}>
              Nuovo componente
            </Button>
          </Box>

          {/* Search bar */}
          <Box sx={{ mb: 2 }}>
            <TextField size="small" fullWidth value={q} onChange={e => setQ(e.target.value)}
              placeholder="Cerca per descrizione, keyword, MPN o produttore..."
              InputProps={{
                startAdornment: <InputAdornment position="start"><SearchIcon sx={{ fontSize: 18, color: '#94a3b8' }} /></InputAdornment>,
                endAdornment: q && (
                  <InputAdornment position="end">
                    <IconButton size="small" onClick={() => setQ('')}><ClearIcon sx={{ fontSize: 16 }} /></IconButton>
                  </InputAdornment>
                ),
              }} />
          </Box>

          {/* Table */}
          <TableContainer sx={{ flex: 1, overflow: 'auto' }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  {COLUMNS.map(col => (
                    <TableCell key={col.id} sortDirection={orderBy === col.id ? order : false}
                      sx={{ minWidth: col.minWidth, whiteSpace: 'nowrap', bgcolor: '#f8fafc' }}>
                      <TableSortLabel active={orderBy === col.id} direction={orderBy === col.id ? order : 'asc'}
                        onClick={() => handleSort(col.id)}>
                        {col.label}
                      </TableSortLabel>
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
                {!loading && !components.length && (
                  <TableRow>
                    <TableCell colSpan={7} sx={{ textAlign: 'center', py: 5, color: '#94a3b8' }}>
                      Nessun componente trovato.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>

          {/* Pagination */}
          <TablePagination component="div" count={sorted.length} page={page}
            onPageChange={(_, p) => setPage(p)} rowsPerPage={rowsPerPage}
            onRowsPerPageChange={e => { setRowsPerPage(parseInt(e.target.value, 10)); setPage(0) }}
            rowsPerPageOptions={[10, 25, 50, 100]}
            labelRowsPerPage="Righe per pagina:"
            labelDisplayedRows={({ from, to, count }) => `${from}-${to} di ${count}`}
            sx={{ flexShrink: 0, '& .MuiTablePagination-selectLabel, & .MuiTablePagination-displayedRows': { fontSize: 13 } }}
          />
        </CardContent>
      </Card>
    </Box>
  )
}
