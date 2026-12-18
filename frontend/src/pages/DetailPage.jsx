import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  Card, CardContent, Typography, Button, Chip, Box, Table, TableHead,
  TableRow, TableCell, TableBody, Divider, Breadcrumbs, Link as MuiLink,
  CircularProgress, Tooltip,
} from '@mui/material'
import EditIcon from '@mui/icons-material/Edit'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import StarIcon from '@mui/icons-material/Star'
import StarBorderIcon from '@mui/icons-material/StarBorder'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import BrokenImageIcon from '@mui/icons-material/BrokenImage'
import { api } from '../api'
import { useT } from '../i18n'

function DataRow({ label, value, mono, link }) {
  const t = useT()
  return (
    <Box sx={{ display: 'flex', py: 0.75, fontSize: 14 }}>
      <Typography sx={{ color: '#94a3b8', width: 140, flexShrink: 0, fontSize: 12, fontWeight: 500, pt: 0.3 }}>
        {label}
      </Typography>
      {link && value ? (
        <Tooltip title={t('detail.open_new_tab')}>
          <MuiLink href={value} target="_blank" rel="noopener"
            sx={{ fontSize: 13, display: 'flex', alignItems: 'center', gap: 0.5, wordBreak: 'break-all' }}>
            {value}
            <OpenInNewIcon sx={{ fontSize: 13 }} />
          </MuiLink>
        </Tooltip>
      ) : (
        <Typography sx={{ fontSize: 14, wordBreak: 'break-all', ...(mono ? { fontFamily: 'monospace', fontSize: 12 } : {}) }}>
          {value || '—'}
        </Typography>
      )}
    </Box>
  )
}

function ComponentPhoto({ photoField }) {
  const [imgError, setImgError] = useState(false)
  const t = useT()

  if (!photoField) return null

  // The photo URL: served from /photos/ by FastAPI static files
  const photoUrl = `/photos/${photoField}`

  if (imgError) {
    return (
      <Box sx={{
        width: '100%', maxWidth: 280, height: 200,
        bgcolor: '#f8fafc', border: '1px dashed #e2e8f0', borderRadius: 2,
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 1,
      }}>
        <BrokenImageIcon sx={{ fontSize: 32, color: '#cbd5e1' }} />
        <Typography sx={{ fontSize: 12, color: '#94a3b8' }}>{t('detail.image_not_found')}</Typography>
        <Typography sx={{ fontSize: 11, color: '#cbd5e1', fontFamily: 'monospace' }}>{photoField}</Typography>
      </Box>
    )
  }

  return (
    <Box sx={{
      width: '100%', maxWidth: 280, borderRadius: 2, overflow: 'hidden',
      border: '1px solid #e2e8f0', bgcolor: '#fff',
      boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
    }}>
      <img
        src={photoUrl}
        alt="Component photo"
        onError={() => setImgError(true)}
        style={{
          width: '100%', height: 'auto', maxHeight: 250,
          objectFit: 'contain', display: 'block',
          padding: 8, background: '#fff',
        }}
      />
     </Box>
  )
}

export default function DetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const t = useT()
  const [comp, setComp] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    api.getComponent(id)
      .then(setComp)
      .catch(() => navigate('/'))
      .finally(() => setLoading(false))
  }, [id])

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
        <CircularProgress />
      </Box>
    )
  }

  if (!comp) return null

  const kicadValue = comp.fields?.find(f => f.field_name === 'Kicad_symbol_value')
  const photoField = comp.fields?.find(f => f.field_name.toLowerCase() === 'photo')
  const otherFields = comp.fields?.filter(f =>
    f.field_name !== 'Kicad_symbol_value' && f.field_name.toLowerCase() !== 'photo'
  ) || []
  const preferredMpn = comp.mpns?.find(m => m.preferred)

  return (
    <>
      <Breadcrumbs sx={{ mb: 2, fontSize: 13 }}>
        <MuiLink underline="hover" color="inherit" sx={{ cursor: 'pointer' }} onClick={() => navigate('/')}>
          {t('nav.components')}
        </MuiLink>
        <Typography color="text.primary" fontSize={13}>{comp.description}</Typography>
      </Breadcrumbs>

      <Card>
        <CardContent>
          {/* Header */}
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
              <Chip label={`ID ${comp.id}`} size="small" />
              <Typography variant="h6" fontWeight={600}>{comp.description}</Typography>
              <Chip label={comp.category_path} size="small" color="info" variant="outlined" />
            </Box>
            <Button
              variant="contained"
              startIcon={<EditIcon />}
              onClick={() => navigate(`/components/${comp.id}/edit`)}
              sx={{ bgcolor: '#2563eb', '&:hover': { bgcolor: '#1d4ed8' }, whiteSpace: 'nowrap' }}
            >
              {t('common.edit')}
            </Button>
          </Box>

          {/* Dati componente + Photo */}
          <Typography variant="overline" color="text.secondary" sx={{ display: 'block', mb: 1.5, letterSpacing: 1 }}>
            {t('detail.section_data')}
          </Typography>
          <Divider sx={{ mb: 2 }} />
          <Box sx={{ display: 'flex', gap: 4, mb: 3 }}>
            {/* Data columns */}
            <Box sx={{ flex: 1, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
              <Box>
                <DataRow label={t('col.description')} value={comp.description} />
                <DataRow label={t('detail.f_description_long')} value={comp.description_long} />
                <DataRow label={t('detail.f_keywords')} value={comp.keywords} />
              </Box>
              <Box>
                <DataRow label={t('col.manufacturer')} value={preferredMpn?.manufacturer_name} />
                <DataRow label={t('detail.f_mpn_preferred')} value={preferredMpn?.mpn_code} mono />
                <DataRow label="Datasheet" value={preferredMpn?.datasheet} link />
                <DataRow label="Symbol" value={comp.symbol} mono />
                <DataRow label="Footprint" value={comp.footprint} mono />
              </Box>
            </Box>
            {/* Photo */}
            {photoField && (
              <Box sx={{ flexShrink: 0 }}>
                <ComponentPhoto photoField={photoField.field_value} />
              </Box>
            )}
          </Box>

          {/* Fields */}
          <Typography variant="overline" color="text.secondary" sx={{ display: 'block', mb: 1.5, letterSpacing: 1 }}>
            {t('detail.section_fields')}
          </Typography>
          <Divider sx={{ mb: 2 }} />
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 1.5, mb: 3 }}>
            {kicadValue && (
              <Box sx={{ bgcolor: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 2, px: 2, py: 1.5 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                  <Typography sx={{ fontSize: 11, color: '#059669', fontWeight: 600 }}>Kicad_symbol_value</Typography>
                  <Chip label="Value" size="small" sx={{ bgcolor: '#059669', color: '#fff', fontSize: 10, height: 20 }} />
                </Box>
                <Typography sx={{ fontSize: 14, fontWeight: 600, color: '#065f46' }}>
                  {kicadValue.field_value}
                </Typography>
              </Box>
            )}
            {otherFields.map(f => (
              <Box key={f.id} sx={{ bgcolor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 2, px: 2, py: 1.5 }}>
                <Typography sx={{ fontSize: 11, color: '#94a3b8', mb: 0.5 }}>{f.field_name}</Typography>
                <Typography sx={{ fontSize: 14, fontWeight: 500 }}>{f.field_value}</Typography>
              </Box>
            ))}
            {!kicadValue && !otherFields.length && (
              <Typography sx={{ color: '#94a3b8', fontSize: 14, gridColumn: '1/-1' }}>
                {t('detail.no_fields')}
              </Typography>
            )}
          </Box>

          {/* MPN */}
          <Typography variant="overline" color="text.secondary" sx={{ display: 'block', mb: 1.5, letterSpacing: 1 }}>
            {t('detail.section_mpns')}
          </Typography>
          <Divider sx={{ mb: 2 }} />
          <Table size="small" sx={{ mb: 3 }}>
            <TableHead>
              <TableRow>
                <TableCell>{t('col.manufacturer')}</TableCell>
                <TableCell>MPN</TableCell>
                <TableCell>Datasheet</TableCell>
                <TableCell align="center">{t('detail.th_preferred')}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {comp.mpns?.map(m => (
                <TableRow key={m.id} sx={{ bgcolor: m.preferred ? '#f0fdf4' : 'transparent' }}>
                  <TableCell sx={{ fontWeight: 500 }}>{m.manufacturer_name}</TableCell>
                  <TableCell sx={{ fontFamily: 'monospace', fontSize: 12 }}>{m.mpn_code}</TableCell>
                  <TableCell sx={{ maxWidth: 200 }}>
                    {m.datasheet ? (
                      <MuiLink href={m.datasheet} target="_blank" rel="noopener"
                        sx={{ fontSize: 12, display: 'flex', alignItems: 'center', gap: 0.5 }}>
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 180 }}>
                          {m.datasheet}
                        </span>
                        <OpenInNewIcon sx={{ fontSize: 12, flexShrink: 0 }} />
                      </MuiLink>
                    ) : '—'}
                  </TableCell>
                  <TableCell align="center">
                    {m.preferred
                      ? <StarIcon sx={{ color: '#f59e0b', fontSize: 18 }} />
                      : <StarBorderIcon sx={{ color: '#cbd5e1', fontSize: 18 }} />
                    }
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>

          {/* Suppliers */}
          <Typography variant="overline" color="text.secondary" sx={{ display: 'block', mb: 1.5, letterSpacing: 1 }}>
            {t('detail.section_suppliers')}
          </Typography>
          <Divider sx={{ mb: 2 }} />
          <Table size="small" sx={{ mb: 3 }}>
            <TableHead>
              <TableRow>
                <TableCell>{t('detail.th_mpn_ref')}</TableCell>
                <TableCell>{t('detail.th_supplier')}</TableCell>
                <TableCell>{t('detail.th_code')}</TableCell>
                <TableCell>{t('detail.th_price')}</TableCell>
                <TableCell>{t('detail.th_currency')}</TableCell>
                <TableCell align="right">Stock</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {comp.suppliers?.map((s, i) => (
                <TableRow key={i}>
                  <TableCell sx={{ fontFamily: 'monospace', fontSize: 12 }}>{s.mpn_code}</TableCell>
                  <TableCell>{s.supplier_name}</TableCell>
                  <TableCell sx={{ fontFamily: 'monospace', fontSize: 12, color: '#64748b' }}>{s.supplier_code}</TableCell>
                  <TableCell>{s.price != null ? Number(s.price).toFixed(4) : '—'}</TableCell>
                  <TableCell sx={{ color: '#64748b' }}>{s.currency}</TableCell>
                  <TableCell align="right">{s.stock != null ? Number(s.stock).toLocaleString() : '—'}</TableCell>
                </TableRow>
              ))}
              {!comp.suppliers?.length && (
                <TableRow>
                  <TableCell colSpan={6} sx={{ textAlign: 'center', py: 3, color: '#94a3b8' }}>
                    {t('detail.no_suppliers')}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>

          <Button startIcon={<ArrowBackIcon />} onClick={() => navigate('/')} sx={{ color: '#94a3b8' }}>
            {t('detail.back_to_list')}
          </Button>
        </CardContent>
      </Card>
    </>
  )
}
