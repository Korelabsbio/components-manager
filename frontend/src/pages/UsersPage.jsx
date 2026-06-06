import { useState, useEffect } from 'react'
import {
  Card, CardContent, Typography, Button, Box, TextField, Table, TableHead,
  TableRow, TableCell, TableBody, Chip, Dialog, DialogTitle, DialogContent,
  DialogActions, Select, MenuItem, FormControl, InputLabel, IconButton,
  Tooltip, Alert, InputAdornment, Switch, Divider,
} from '@mui/material'
import PersonAddIcon from '@mui/icons-material/PersonAdd'
import EditIcon from '@mui/icons-material/Edit'
import LockResetIcon from '@mui/icons-material/LockReset'
import VisibilityIcon from '@mui/icons-material/Visibility'
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import BlockIcon from '@mui/icons-material/Block'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'

const ROLE_CONFIG = {
  admin: { label: 'Admin', color: '#dc2626', bg: '#fef2f2' },
  readwrite: { label: 'Read/Write', color: '#2563eb', bg: '#eff6ff' },
  readonly: { label: 'Read Only', color: '#64748b', bg: '#f1f5f9' },
}

export default function UsersPage({ showToast, currentUser }) {
  const navigate = useNavigate()
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [newDialog, setNewDialog] = useState(false)
  const [newUser, setNewUser] = useState({ username: '', password: '', confirmPassword: '', role: 'readonly', full_name: '', email: '' })
  const [newError, setNewError] = useState('')
  const [showNewPw, setShowNewPw] = useState(false)
  const [creating, setCreating] = useState(false)
  const [editDialog, setEditDialog] = useState(false)
  const [editUser, setEditUser] = useState(null)
  const [editError, setEditError] = useState('')
  const [saving, setSaving] = useState(false)
  const [pwDialog, setPwDialog] = useState(false)
  const [pwForm, setPwForm] = useState({ old_password: '', new_password: '', confirm_password: '' })
  const [pwError, setPwError] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [changingPw, setChangingPw] = useState(false)

  const loadUsers = async () => {
    setLoading(true)
    try { setUsers(await api.listUsers()) } catch (e) { showToast(e.message, 'error') }
    setLoading(false)
  }
  useEffect(() => { loadUsers() }, [])

  const handleCreate = async () => {
    setNewError('')
    if (!newUser.username.trim()) { setNewError('Username obbligatorio'); return }
    if (!newUser.password.trim()) { setNewError('Password obbligatoria'); return }
    if (newUser.password.length < 6) { setNewError('Password almeno 6 caratteri'); return }
    if (newUser.password !== newUser.confirmPassword) { setNewError('Le password non coincidono'); return }
    setCreating(true)
    try {
      await api.register({ username: newUser.username, password: newUser.password, role: newUser.role, full_name: newUser.full_name, email: newUser.email })
      showToast(`Utente "${newUser.username}" creato`)
      setNewDialog(false)
      setNewUser({ username: '', password: '', confirmPassword: '', role: 'readonly', full_name: '', email: '' })
      loadUsers()
    } catch (e) { setNewError(e.message) }
    setCreating(false)
  }

  const handleSaveEdit = async () => {
    if (!editUser) return
    setSaving(true); setEditError('')
    try {
      await api.updateUser(editUser.id, { role: editUser.role, full_name: editUser.full_name, email: editUser.email, is_active: editUser.is_active })
      showToast('Utente aggiornato'); setEditDialog(false); loadUsers()
    } catch (e) { setEditError(e.message) }
    setSaving(false)
  }

  const handleChangePassword = async () => {
    setPwError('')
    if (!pwForm.old_password) { setPwError('Password attuale obbligatoria'); return }
    if (pwForm.new_password.length < 6) { setPwError('Nuova password almeno 6 caratteri'); return }
    if (pwForm.new_password !== pwForm.confirm_password) { setPwError('Le password non coincidono'); return }
    setChangingPw(true)
    try {
      await api.changePassword(pwForm.old_password, pwForm.new_password)
      showToast('Password cambiata'); setPwDialog(false); setPwForm({ old_password: '', new_password: '', confirm_password: '' })
    } catch (e) { setPwError(e.message) }
    setChangingPw(false)
  }

  const pwEndAdornment = (<InputAdornment position="end"><IconButton size="small" onClick={() => setShowPw(!showPw)}>{showPw ? <VisibilityOffIcon fontSize="small" /> : <VisibilityIcon fontSize="small" />}</IconButton></InputAdornment>)
  const newPwEndAdornment = (<InputAdornment position="end"><IconButton size="small" onClick={() => setShowNewPw(!showNewPw)}>{showNewPw ? <VisibilityOffIcon fontSize="small" /> : <VisibilityIcon fontSize="small" />}</IconButton></InputAdornment>)

  return (
    <>
      <Card>
        <CardContent>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3, flexWrap: 'wrap', gap: 1 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <Button startIcon={<ArrowBackIcon />} onClick={() => navigate('/')} sx={{ color: '#94a3b8', minWidth: 0 }}>Indietro</Button>
              <Typography variant="h6" fontWeight={600}>Gestione Utenti</Typography>
            </Box>
            <Box sx={{ display: 'flex', gap: 1 }}>
              <Button variant="outlined" startIcon={<LockResetIcon />}
                onClick={() => { setPwDialog(true); setPwError(''); setPwForm({ old_password: '', new_password: '', confirm_password: '' }) }}
                sx={{ textTransform: 'none', borderColor: '#e2e8f0', color: '#64748b' }}>Cambia mia password</Button>
              <Button variant="contained" startIcon={<PersonAddIcon />}
                onClick={() => { setNewDialog(true); setNewError('') }}
                sx={{ bgcolor: '#059669', '&:hover': { bgcolor: '#047857' }, textTransform: 'none' }}>Nuovo utente</Button>
            </Box>
          </Box>
          <Table size="small">
            <TableHead><TableRow>
              <TableCell sx={{ fontWeight: 600 }}>ID</TableCell><TableCell sx={{ fontWeight: 600 }}>Username</TableCell>
              <TableCell sx={{ fontWeight: 600 }}>Nome</TableCell><TableCell sx={{ fontWeight: 600 }}>Email</TableCell>
              <TableCell sx={{ fontWeight: 600 }}>Ruolo</TableCell><TableCell sx={{ fontWeight: 600 }} align="center">Stato</TableCell>
              <TableCell sx={{ fontWeight: 600 }}>Creato</TableCell><TableCell sx={{ fontWeight: 600 }} align="center">Azioni</TableCell>
            </TableRow></TableHead>
            <TableBody>
              {users.map(u => {
                const rc = ROLE_CONFIG[u.role] || ROLE_CONFIG.readonly
                return (<TableRow key={u.id} sx={{ opacity: u.is_active ? 1 : 0.5 }}>
                  <TableCell sx={{ fontFamily: 'monospace', fontSize: 12, color: '#94a3b8' }}>{u.id}</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>{u.username}{u.id === currentUser?.id && <Chip label="tu" size="small" sx={{ ml: 1, height: 18, fontSize: 10, bgcolor: '#ecfdf5', color: '#059669' }} />}</TableCell>
                  <TableCell>{u.full_name || '—'}</TableCell>
                  <TableCell sx={{ color: '#64748b', fontSize: 13 }}>{u.email || '—'}</TableCell>
                  <TableCell><Chip label={rc.label} size="small" sx={{ bgcolor: rc.bg, color: rc.color, fontWeight: 600, fontSize: 11 }} /></TableCell>
                  <TableCell align="center">{u.is_active ? <Tooltip title="Attivo"><CheckCircleIcon sx={{ fontSize: 18, color: '#059669' }} /></Tooltip> : <Tooltip title="Disabilitato"><BlockIcon sx={{ fontSize: 18, color: '#dc2626' }} /></Tooltip>}</TableCell>
                  <TableCell sx={{ fontSize: 12, color: '#94a3b8' }}>{new Date(u.created_at).toLocaleDateString('it-IT')}</TableCell>
                  <TableCell align="center"><Tooltip title="Modifica"><IconButton size="small" onClick={() => { setEditUser({ ...u }); setEditError(''); setEditDialog(true) }}><EditIcon fontSize="small" color="info" /></IconButton></Tooltip></TableCell>
                </TableRow>)
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* New user */}
      <Dialog open={newDialog} onClose={() => setNewDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle><PersonAddIcon color="success" sx={{ mr: 1 }} />Nuovo utente</DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 1 }}>
            <TextField size="small" label="Username" fullWidth autoFocus value={newUser.username} onChange={e => setNewUser(u => ({ ...u, username: e.target.value }))} />
            <TextField size="small" label="Nome completo" fullWidth value={newUser.full_name} onChange={e => setNewUser(u => ({ ...u, full_name: e.target.value }))} />
            <TextField size="small" label="Email" fullWidth value={newUser.email} onChange={e => setNewUser(u => ({ ...u, email: e.target.value }))} />
            <FormControl size="small" fullWidth><InputLabel>Ruolo</InputLabel>
              <Select value={newUser.role} onChange={e => setNewUser(u => ({ ...u, role: e.target.value }))} label="Ruolo">
                <MenuItem value="readonly">Read Only</MenuItem><MenuItem value="readwrite">Read/Write</MenuItem><MenuItem value="admin">Admin</MenuItem>
              </Select></FormControl>
            <Divider />
            <TextField size="small" label="Password" fullWidth type={showNewPw ? 'text' : 'password'} value={newUser.password} onChange={e => setNewUser(u => ({ ...u, password: e.target.value }))} slotProps={{ input: { endAdornment: newPwEndAdornment } }} />
            <TextField size="small" label="Conferma password" fullWidth type={showNewPw ? 'text' : 'password'} value={newUser.confirmPassword} onChange={e => setNewUser(u => ({ ...u, confirmPassword: e.target.value }))} />
            {newError && <Alert severity="error" sx={{ fontSize: 13 }}>{newError}</Alert>}
          </Box>
        </DialogContent>
        <DialogActions><Button onClick={() => setNewDialog(false)}>Annulla</Button><Button onClick={handleCreate} variant="contained" disabled={creating} sx={{ bgcolor: '#059669' }}>{creating ? 'Creazione...' : 'Crea utente'}</Button></DialogActions>
      </Dialog>

      {/* Edit user */}
      <Dialog open={editDialog} onClose={() => setEditDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle><EditIcon color="info" sx={{ mr: 1 }} />Modifica — {editUser?.username}</DialogTitle>
        <DialogContent>{editUser && (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 1 }}>
            <TextField size="small" label="Username" fullWidth disabled value={editUser.username} />
            <TextField size="small" label="Nome completo" fullWidth value={editUser.full_name || ''} onChange={e => setEditUser(u => ({ ...u, full_name: e.target.value }))} />
            <TextField size="small" label="Email" fullWidth value={editUser.email || ''} onChange={e => setEditUser(u => ({ ...u, email: e.target.value }))} />
            <FormControl size="small" fullWidth><InputLabel>Ruolo</InputLabel><Select value={editUser.role} onChange={e => setEditUser(u => ({ ...u, role: e.target.value }))} label="Ruolo"><MenuItem value="readonly">Read Only</MenuItem><MenuItem value="readwrite">Read/Write</MenuItem><MenuItem value="admin">Admin</MenuItem></Select></FormControl>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}><Typography sx={{ fontSize: 14 }}>Account attivo</Typography><Switch checked={editUser.is_active} onChange={e => setEditUser(u => ({ ...u, is_active: e.target.checked }))} color="success" /></Box>
            {editUser.id === currentUser?.id && <Alert severity="warning" sx={{ fontSize: 12 }}>Stai modificando il tuo account.</Alert>}
            {editError && <Alert severity="error" sx={{ fontSize: 13 }}>{editError}</Alert>}
          </Box>
        )}</DialogContent>
        <DialogActions><Button onClick={() => setEditDialog(false)}>Annulla</Button><Button onClick={handleSaveEdit} variant="contained" disabled={saving} sx={{ bgcolor: '#2563eb' }}>{saving ? 'Salvataggio...' : 'Salva'}</Button></DialogActions>
      </Dialog>

      {/* Change password */}
      <Dialog open={pwDialog} onClose={() => setPwDialog(false)} maxWidth="xs" fullWidth>
        <DialogTitle><LockResetIcon color="warning" sx={{ mr: 1 }} />Cambia password</DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 1 }}>
            <TextField size="small" label="Password attuale" fullWidth type={showPw ? 'text' : 'password'} value={pwForm.old_password} onChange={e => setPwForm(f => ({ ...f, old_password: e.target.value }))} slotProps={{ input: { endAdornment: pwEndAdornment } }} />
            <Divider />
            <TextField size="small" label="Nuova password" fullWidth type={showPw ? 'text' : 'password'} value={pwForm.new_password} onChange={e => setPwForm(f => ({ ...f, new_password: e.target.value }))} />
            <TextField size="small" label="Conferma nuova" fullWidth type={showPw ? 'text' : 'password'} value={pwForm.confirm_password} onChange={e => setPwForm(f => ({ ...f, confirm_password: e.target.value }))} />
            {pwError && <Alert severity="error" sx={{ fontSize: 13 }}>{pwError}</Alert>}
          </Box>
        </DialogContent>
        <DialogActions><Button onClick={() => setPwDialog(false)}>Annulla</Button><Button onClick={handleChangePassword} variant="contained" disabled={changingPw} sx={{ bgcolor: '#f59e0b', color: '#1e293b' }}>{changingPw ? 'Cambio...' : 'Cambia password'}</Button></DialogActions>
      </Dialog>
    </>
  )
}
