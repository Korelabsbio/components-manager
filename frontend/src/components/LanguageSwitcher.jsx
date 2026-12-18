import { useState } from 'react'
import { Box, Menu, MenuItem, ListItemText, Typography } from '@mui/material'
import LanguageIcon from '@mui/icons-material/Language'
import CheckIcon from '@mui/icons-material/Check'
import { LANGS, useLang } from '../i18n'

export default function LanguageSwitcher() {
  const { lang, setLang } = useLang()
  const [anchor, setAnchor] = useState(null)
  const current = LANGS.find(l => l.code === lang) || LANGS[0]

  return (
    <>
      <Box onClick={(e) => setAnchor(e.currentTarget)}
        sx={{ display: 'flex', alignItems: 'center', gap: 0.6, cursor: 'pointer',
          px: 1.2, py: 0.8, borderRadius: '10px', border: '1px solid rgba(255,255,255,0.1)',
          bgcolor: 'rgba(255,255,255,0.05)',
          '&:hover': { bgcolor: 'rgba(255,255,255,0.1)' } }}>
        <LanguageIcon sx={{ fontSize: 18, color: '#94a3b8' }} />
        <Typography sx={{ color: '#e2e8f0', fontSize: 12, fontWeight: 600 }}>{current.short}</Typography>
        <Box component="span" sx={{ fontSize: 9, color: '#94a3b8' }}>▾</Box>
      </Box>
      <Menu anchorEl={anchor} open={Boolean(anchor)} onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        sx={{ '& .MuiPaper-root': { borderRadius: '10px', mt: 0.5, minWidth: 170 } }}>
        {LANGS.map(l => (
          <MenuItem key={l.code} selected={l.code === lang}
            onClick={() => { setLang(l.code); setAnchor(null) }}>
            <Box component="span" sx={{ mr: 1.2, fontSize: 16 }}>{l.flag}</Box>
            <ListItemText>{l.label}</ListItemText>
            {l.code === lang && <CheckIcon sx={{ fontSize: 16, color: '#059669', ml: 1 }} />}
          </MenuItem>
        ))}
      </Menu>
    </>
  )
}
