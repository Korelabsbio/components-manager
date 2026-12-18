import { useState, useEffect } from 'react'
import {
  Dialog, DialogTitle, DialogContent, DialogActions, Button, Typography,
  Box, TextField, Alert, Chip, CircularProgress, Divider,
} from '@mui/material'
import WarningAmberIcon from '@mui/icons-material/WarningAmber'
import DeleteForeverIcon from '@mui/icons-material/DeleteForever'
import { api } from '../api'
import { useT } from '../i18n'

/**
 * Conferma per l'eliminazione a cascata di una categoria.
 * Mostra l'anteprima di cosa verrà cancellato e richiede la digitazione
 * esatta del path prima di abilitare il pulsante distruttivo.
 *
 * Props: open, categoryId, onClose(), onDeleted(result)
 */
export default function DeleteCategoryDialog({ open, categoryId, onClose, onDeleted }) {
  const t = useT()
  const [preview, setPreview] = useState(null)
  const [loading, setLoading] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')
  const [typed, setTyped] = useState('')

  useEffect(() => {
    if (!open || !categoryId) return
    setPreview(null); setTyped(''); setError(''); setLoading(true)
    api.previewDeleteCategory(categoryId)
      .then(setPreview)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }, [open, categoryId])

  const path = preview?.category?.path || ''
  const canDelete = !!path && typed.trim() === path && !deleting

  const handleDelete = async () => {
    setDeleting(true); setError('')
    try {
      const res = await api.deleteCategory(categoryId, path)
      onDeleted?.(res)
      onClose?.()
    } catch (e) {
      setError(e.message)
    }
    setDeleting(false)
  }

  return (
    <Dialog open={open} onClose={deleting ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1, fontSize: 17, fontWeight: 600 }}>
        <WarningAmberIcon sx={{ color: '#dc2626' }} />
        {t('catdel.title')}
      </DialogTitle>

      <DialogContent dividers>
        {loading && (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}><CircularProgress size={26} /></Box>
        )}

        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

        {preview && (
          <>
            <Alert severity="error" icon={false} sx={{ mb: 2 }}>
              <Typography sx={{ fontSize: 13, fontWeight: 700, mb: 0.5 }}>
                {preview.category.path}
              </Typography>
              <Typography sx={{ fontSize: 13 }}>
                {t('catdel.summary', {
                  cats: preview.subcategories.length + 1,
                  comps: preview.component_count,
                })}
              </Typography>
              <Typography sx={{ fontSize: 12, mt: 0.5 }}>{t('catdel.irreversible')}</Typography>
            </Alert>

            {preview.subcategories.length > 0 && (
              <Box sx={{ mb: 2 }}>
                <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '.05em', mb: 0.8 }}>
                  {t('catdel.subcategories')}
                </Typography>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.6, maxHeight: 110, overflowY: 'auto' }}>
                  {preview.subcategories.map(c => (
                    <Chip key={c.id} label={c.path} size="small" variant="outlined" sx={{ fontSize: 11 }} />
                  ))}
                </Box>
              </Box>
            )}

            {preview.components.length > 0 && (
              <Box sx={{ mb: 2 }}>
                <Typography sx={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '.05em', mb: 0.8 }}>
                  {t('catdel.components_preview', { n: preview.components.length, tot: preview.component_count })}
                </Typography>
                <Box sx={{ maxHeight: 150, overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: 1 }}>
                  {preview.components.map(c => (
                    <Box key={c.id} sx={{ px: 1.2, py: 0.5, fontSize: 12, borderBottom: '1px solid #f1f5f9', display: 'flex', gap: 1 }}>
                      <span style={{ color: '#94a3b8', minWidth: 42 }}>#{c.id}</span>
                      <span style={{ flex: 1 }}>{c.description}</span>
                    </Box>
                  ))}
                </Box>
              </Box>
            )}

            <Divider sx={{ my: 2 }} />

            <Typography sx={{ fontSize: 13, mb: 1 }}>
              {t('catdel.confirm_label')} <b>{path}</b>
            </Typography>
            <TextField
              fullWidth size="small" autoComplete="off"
              value={typed} onChange={e => setTyped(e.target.value)}
              placeholder={path}
              error={typed.length > 0 && typed.trim() !== path}
              helperText={typed.length > 0 && typed.trim() !== path ? t('catdel.mismatch') : ' '}
            />

            <Typography sx={{ fontSize: 12, color: '#64748b' }}>
              {t('catdel.kicad_hint')}
            </Typography>
          </>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 2 }}>
        <Button onClick={onClose} disabled={deleting} sx={{ textTransform: 'none' }}>
          {t('common.cancel')}
        </Button>
        <Button
          variant="contained" color="error" disableElevation
          startIcon={deleting ? <CircularProgress size={16} color="inherit" /> : <DeleteForeverIcon />}
          disabled={!canDelete} onClick={handleDelete}
          sx={{ textTransform: 'none' }}
        >
          {t('catdel.confirm_button')}
        </Button>
      </DialogActions>
    </Dialog>
  )
}
