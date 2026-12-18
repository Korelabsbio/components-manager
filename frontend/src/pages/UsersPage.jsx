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
import { useT } from '../i18n'

const ROLE_CONFIG = {
  admin: { labelKey: 'role.admin', color: '#dc2626', bg: '#fef2f2' },
  readwrite: { labelKey: 'role.readwrite', color: '#2563eb', bg: '#eff6ff' },
  readonly: { labelKey: 'role.readonly', color: '#64748b', bg: '#f1f5f9' },
}

export default function UsersPage({ showToast, currentUser }) {
  const navigate = useNavigate()
  const t = useT()
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)

  // New user dialog
  const [newDialog, setNewDialog] = useState(false)
  const [newUser, setNewUser] = useState({ username: '', password: '', confirmPassword: '', role: 'readonly', full_name: '', email: '' })
  const [newError, setNewError] = useState('')
  const [showNewPw, setShowNewPw] = useState(false)
  const [creating, setCreating] = useState(false)

  // Edit user dialog
  const [editDialog, setEditDialog] = useState(false)
  const [editUser, setEditUser] = useState(null)
  const [editError, setEditError] = useState('')
  const [saving, setSaving] = useState(false)

  // Change password dialog
  const [pwDialog, setPwDialog] = useState(false)
  const [pwForm, setPwForm] = useState({ old_password: '', new_password: '', confirm_password: '' })
  const [pwError, setPwError] = useState('')
  const [showPw, setShowPw] = useState(false)
  const [changingPw, setChangingPw] = useState(false)

  const loadUsers = async () => {
    setLoading(true)
    try {
      const data = await api.listUsers()
      setUsers(data)
    } catch (e) { showToast(e.message, 'error') }
    setLoading(false)
  }

  useEffect(() => { loadUsers() }, [])

  // ── Create user ──
  const handleCreate = async () => {
    setNewError('')
    if (!newUser.username.trim()) { setNewError(t('users.err_username_required')); return }
    if (!newUser.password.trim()) { setNewError(t('users.err_password_required')); return }
    if (newUser.password.length < 6) { setNewError(t('setup.err_min')); return }
    if (newUser.password !== newUser.confirmPassword) { setNewError(t('setup.err_mismatch')); return }

    setCreating(true)
    try {
      await api.register({
        username: newUser.username,
        password: newUser.password,
        role: newUser.role,
        full_name: newUser.full_name,
        email: newUser.email,
      })
      showToast(t('users.toast_created', { name: newUser.username }))
      setNewDialog(false)
      setNewUser({ username: '', password: '', confirmPassword: '', role: 'readonly', full_name: '', email: '' })
      loadUsers()
    } catch (e) { setNewError(e.message) }
    setCreating(false)
  }

  // ── Edit user ──
  const openEdit = (user) => {
    setEditUser({ ...user })
    setEditError('')
    setEditDialog(true)
  }

  const handleSaveEdit = async () => {
    if (!editUser) return
    setSaving(true)
    setEditError('')
    try {
      await api.updateUser(editUser.id, {
        role: editUser.role,
        full_name: editUser.full_name,
        email: editUser.email,
        is_active: editUser.is_active,
      })
      showToast(t('users.toast_updated'))
      setEditDialog(false)
      loadUsers()
    } catch (e) { setEditError(e.message) }
    setSaving(false)
  }

  // ── Change own password ──
  const handleChangePassword = async () => {
    setPwError('')
    if (!pwForm.old_password) { setPwError(t('users.err_current_pw')); return }
    if (!pwForm.new_password) { setPwError(t('users.err_new_pw')); return }
    if (pwForm.new_password.length < 6) { setPwError(t('users.err_new_pw_min')); return }
    if (pwForm.new_password !== pwForm.confirm_password) { setPwError(t('setup.err_mismatch')); return }

    setChangingPw(true)
    try {
      await api.changePassword(pwForm.old_password, pwForm.new_password)
      showToast(t('users.toast_pw_changed'))
      setPwDialog(false)
      setPwForm({ old_password: '', new_password: '', confirm_password: '' })
    } catch (e) { setPwError(e.message) }
    setChangingPw(false)
  }

  const pwEndAdornment = (
    <InputAdornment position="end">
      <IconButton size="small" onClick={() => setShowPw(!showPw)}>
        {showPw ? <VisibilityOffIcon fontSize="small" /> : <VisibilityIcon fontSize="small" />}
      </IconButton>
    </InputAdornment>
  )

  const newPwEndAdornment = (
    <InputAdornment position="end">
      <IconButton size="small" onClick={() => setShowNewPw(!showNewPw)}>
        {showNewPw ? <VisibilityOffIcon fontSize="small" /> : <VisibilityIcon fontSize="small" />}
      </IconButton>
    </InputAdornment>
  )

  return (
    <>
      <Card>
        <CardContent>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3, flexWrap: 'wrap', gap: 1 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <Button startIcon={<ArrowBackIcon />} onClick={() => navigate('/')} sx={{ color: '#94a3b8', minWidth: 0 }}>
                {t('common.back')}
              </Button>
              <Typography variant="h6" fontWeight={600}>{t('user.manage')}</Typography>
            </Box>
            <Box sx={{ display: 'flex', gap: 1 }}>
              <Button variant="outlined" startIcon={<LockResetIcon />}
                onClick={() => { setPwDialog(true); setPwError(''); setPwForm({ old_password: '', new_password: '', confirm_password: '' }) }}
                sx={{ textTransform: 'none', borderColor: '#e2e8f0', color: '#64748b' }}>
                {t('users.change_my_pw')}
              </Button>
              <Button variant="contained" startIcon={<PersonAddIcon />}
                onClick={() => { setNewDialog(true); setNewError(''); setNewUser({ username: '', password: '', confirmPassword: '', role: 'readonly', full_name: '', email: '' }) }}
                sx={{ bgcolor: '#059669', '&:hover': { bgcolor: '#047857' }, textTransform: 'none' }}>
                {t('users.new_user')}
              </Button>
            </Box>
          </Box>

          {/* Users table */}
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell sx={{ fontWeight: 600 }}>ID</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>{t('login.username')}</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>{t('users.full_name')}</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>{t('users.email')}</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>{t('users.role')}</TableCell>
                <TableCell sx={{ fontWeight: 600 }} align="center">{t('col.status')}</TableCell>
                <TableCell sx={{ fontWeight: 600 }}>{t('users.created_at')}</TableCell>
                <TableCell sx={{ fontWeight: 600 }} align="center">{t('users.actions')}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {users.map(u => {
                const rc = ROLE_CONFIG[u.role] || ROLE_CONFIG.readonly
                return (
                  <TableRow key={u.id} sx={{ opacity: u.is_active ? 1 : 0.5 }}>
                    <TableCell sx={{ fontFamily: 'monospace', fontSize: 12, color: '#94a3b8' }}>{u.id}</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>
                      {u.username}
                      {u.id === currentUser?.id && (
                        <Chip label={t('users.you')} size="small" sx={{ ml: 1, height: 18, fontSize: 10, bgcolor: '#ecfdf5', color: '#059669' }} />
                      )}
                    </TableCell>
                    <TableCell>{u.full_name || '—'}</TableCell>
                    <TableCell sx={{ color: '#64748b', fontSize: 13 }}>{u.email || '—'}</TableCell>
                    <TableCell>
                      <Chip label={t(rc.labelKey)} size="small" sx={{ bgcolor: rc.bg, color: rc.color, fontWeight: 600, fontSize: 11 }} />
                    </TableCell>
                    <TableCell align="center">
                      {u.is_active
                        ? <Tooltip title={t('users.active')}><CheckCircleIcon sx={{ fontSize: 18, color: '#059669' }} /></Tooltip>
                        : <Tooltip title={t('users.disabled')}><BlockIcon sx={{ fontSize: 18, color: '#dc2626' }} /></Tooltip>
                      }
                    </TableCell>
                    <TableCell sx={{ fontSize: 12, color: '#94a3b8' }}>
                      {new Date(u.created_at).toLocaleDateString('it-IT')}
                    </TableCell>
                    <TableCell align="center">
                      <Tooltip title={t('users.edit_user')}>
                        <IconButton size="small" onClick={() => openEdit(u)}>
                          <EditIcon fontSize="small" color="info" />
                        </IconButton>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                )
              })}
              {!loading && !users.length && (
                <TableRow>
                  <TableCell colSpan={8} sx={{ textAlign: 'center', py: 5, color: '#94a3b8' }}>
                    {t('users.no_users')}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* ═══ New user dialog ═══ */}
      <Dialog open={newDialog} onClose={() => setNewDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <PersonAddIcon color="success" />{t('users.new_user')}
        </DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 1 }}>
            <TextField size="small" label={t('login.username')} fullWidth autoFocus required
              value={newUser.username} onChange={e => setNewUser(u => ({ ...u, username: e.target.value }))} />
            <TextField size="small" label={t('users.full_name')} fullWidth
              value={newUser.full_name} onChange={e => setNewUser(u => ({ ...u, full_name: e.target.value }))} />
            <TextField size="small" label={t('users.email')} fullWidth type="email"
              value={newUser.email} onChange={e => setNewUser(u => ({ ...u, email: e.target.value }))} />
            <FormControl size="small" fullWidth>
              <InputLabel>{t('users.role')}</InputLabel>
              <Select value={newUser.role} onChange={e => setNewUser(u => ({ ...u, role: e.target.value }))} label={t('users.role')}>
                <MenuItem value="readonly">
                  <Box><Typography sx={{ fontSize: 14, fontWeight: 500 }}>{t('role.readonly')}</Typography>
                    <Typography sx={{ fontSize: 11, color: '#94a3b8' }}>{t('users.role_readonly_desc')}</Typography></Box>
                </MenuItem>
                <MenuItem value="readwrite">
                  <Box><Typography sx={{ fontSize: 14, fontWeight: 500 }}>{t('role.readwrite')}</Typography>
                    <Typography sx={{ fontSize: 11, color: '#94a3b8' }}>{t('users.role_readwrite_desc')}</Typography></Box>
                </MenuItem>
                <MenuItem value="admin">
                  <Box><Typography sx={{ fontSize: 14, fontWeight: 500 }}>{t('role.admin')}</Typography>
                    <Typography sx={{ fontSize: 11, color: '#94a3b8' }}>{t('users.role_admin_desc')}</Typography></Box>
                </MenuItem>
              </Select>
            </FormControl>
            <Divider />
            <TextField size="small" label={t('login.password')} fullWidth required
              type={showNewPw ? 'text' : 'password'}
              value={newUser.password} onChange={e => setNewUser(u => ({ ...u, password: e.target.value }))}
              slotProps={{ input: { endAdornment: newPwEndAdornment } }} />
            <TextField size="small" label={t('setup.confirm_password')} fullWidth required
              type={showNewPw ? 'text' : 'password'}
              value={newUser.confirmPassword} onChange={e => setNewUser(u => ({ ...u, confirmPassword: e.target.value }))} />
            {newError && <Alert severity="error" sx={{ fontSize: 13 }}>{newError}</Alert>}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setNewDialog(false)}>{t('common.cancel')}</Button>
          <Button onClick={handleCreate} variant="contained" disabled={creating}
            sx={{ bgcolor: '#059669', '&:hover': { bgcolor: '#047857' } }}>
            {creating ? t('setup.creating') : t('users.create_user')}
          </Button>
        </DialogActions>
      </Dialog>

      {/* ═══ Edit user dialog ═══ */}
      <Dialog open={editDialog} onClose={() => setEditDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <EditIcon color="info" />{t('users.edit_user_title', { name: editUser?.username || '' })}
        </DialogTitle>
        <DialogContent>
          {editUser && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 1 }}>
              <TextField size="small" label={t('login.username')} fullWidth disabled value={editUser.username} />
              <TextField size="small" label={t('users.full_name')} fullWidth
                value={editUser.full_name || ''} onChange={e => setEditUser(u => ({ ...u, full_name: e.target.value }))} />
              <TextField size="small" label={t('users.email')} fullWidth type="email"
                value={editUser.email || ''} onChange={e => setEditUser(u => ({ ...u, email: e.target.value }))} />
              <FormControl size="small" fullWidth>
                <InputLabel>{t('users.role')}</InputLabel>
                <Select value={editUser.role} onChange={e => setEditUser(u => ({ ...u, role: e.target.value }))} label={t('users.role')}>
                  <MenuItem value="readonly">{t('role.readonly')}</MenuItem>
                  <MenuItem value="readwrite">{t('role.readwrite')}</MenuItem>
                  <MenuItem value="admin">{t('role.admin')}</MenuItem>
                </Select>
              </FormControl>
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', px: 1 }}>
                <Box>
                  <Typography sx={{ fontSize: 14, fontWeight: 500 }}>{t('users.account_active')}</Typography>
                  <Typography sx={{ fontSize: 12, color: '#94a3b8' }}>
                    {editUser.is_active ? t('users.user_can_login') : t('users.user_disabled')}
                  </Typography>
                </Box>
                <Switch checked={editUser.is_active}
                  onChange={e => setEditUser(u => ({ ...u, is_active: e.target.checked }))}
                  color="success" />
              </Box>
              {editUser.id === currentUser?.id && (
                <Alert severity="warning" sx={{ fontSize: 12 }}>
                  {t('users.warn_self_edit')}
                </Alert>
              )}
              {editError && <Alert severity="error" sx={{ fontSize: 13 }}>{editError}</Alert>}
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditDialog(false)}>{t('common.cancel')}</Button>
          <Button onClick={handleSaveEdit} variant="contained" disabled={saving}
            sx={{ bgcolor: '#2563eb', '&:hover': { bgcolor: '#1d4ed8' } }}>
            {saving ? t('common.saving') : t('common.save')}
          </Button>
        </DialogActions>
      </Dialog>

      {/* ═══ Change password dialog ═══ */}
      <Dialog open={pwDialog} onClose={() => setPwDialog(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <LockResetIcon color="warning" />{t('users.change_pw')}
        </DialogTitle>
        <DialogContent>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 1 }}>
            <TextField size="small" label={t('users.current_password')} fullWidth autoFocus
              type={showPw ? 'text' : 'password'}
              value={pwForm.old_password} onChange={e => setPwForm(f => ({ ...f, old_password: e.target.value }))}
              slotProps={{ input: { endAdornment: pwEndAdornment } }} />
            <Divider />
            <TextField size="small" label={t('users.new_password')} fullWidth
              type={showPw ? 'text' : 'password'}
              value={pwForm.new_password} onChange={e => setPwForm(f => ({ ...f, new_password: e.target.value }))} />
            <TextField size="small" label={t('users.confirm_new_password')} fullWidth
              type={showPw ? 'text' : 'password'}
              value={pwForm.confirm_password} onChange={e => setPwForm(f => ({ ...f, confirm_password: e.target.value }))} />
            {pwError && <Alert severity="error" sx={{ fontSize: 13 }}>{pwError}</Alert>}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPwDialog(false)}>{t('common.cancel')}</Button>
          <Button onClick={handleChangePassword} variant="contained" disabled={changingPw}
            sx={{ bgcolor: '#f59e0b', color: '#1e293b', '&:hover': { bgcolor: '#d97706' } }}>
            {changingPw ? t('users.changing_pw') : t('users.change_pw')}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  )
}
