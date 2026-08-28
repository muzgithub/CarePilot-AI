import { useEffect, useMemo, useState } from 'react'
import { useLanguage } from '../context/LanguageContext'
import { fetchPublicSiteContent } from '../api/client'
import { getHospitalSiteContent } from '../data/hospitalSiteI18n'

function mergeSiteContent(lang, apiContent) {
  const defaults = getHospitalSiteContent(lang)
  if (!apiContent || typeof apiContent !== 'object') return defaults
  return {
    ...defaults,
    ...apiContent,
    nav: { ...defaults.nav, ...apiContent.nav },
    emergency: { ...defaults.emergency, ...apiContent.emergency },
    footer: { ...defaults.footer, ...apiContent.footer },
    shared: { ...defaults.shared, ...apiContent.shared },
    home: { ...defaults.home, ...apiContent.home },
    about: { ...defaults.about, ...apiContent.about },
    services: { ...defaults.services, ...apiContent.services },
    contact: { ...defaults.contact, ...apiContent.contact },
    contactInfo: { ...defaults.contactInfo, ...apiContent.contactInfo },
    doctorsPage: { ...(defaults.doctorsPage || {}), ...(apiContent.doctorsPage || {}) },
    guestBook: { ...(defaults.guestBook || {}), ...(apiContent.guestBook || {}) },
    stats: apiContent.stats?.length ? apiContent.stats : defaults.stats,
    departments: apiContent.departments?.length ? apiContent.departments : defaults.departments,
    careFlowSteps: apiContent.careFlowSteps?.length ? apiContent.careFlowSteps : defaults.careFlowSteps,
    hospitalServices: apiContent.hospitalServices?.length ? apiContent.hospitalServices : defaults.hospitalServices,
    hospitalValues: apiContent.hospitalValues?.length ? apiContent.hospitalValues : defaults.hospitalValues,
  }
}

export function useHospitalSiteContent() {
  const { lang, t } = useLanguage()
  const [content, setContent] = useState(() => getHospitalSiteContent(lang))
  const [source, setSource] = useState('static')

  useEffect(() => {
    let active = true
    const defaults = getHospitalSiteContent(lang)
    setContent(defaults)
    fetchPublicSiteContent(lang)
      .then((res) => {
        if (!active) return
        if (res?.data?.content) {
          setContent(mergeSiteContent(lang, res.data.content))
          setSource(res.data.source || 'cms')
        }
      })
      .catch(() => {
        if (active) {
          setContent(getHospitalSiteContent(lang))
          setSource('static')
        }
      })
    return () => {
      active = false
    }
  }, [lang])

  return useMemo(() => ({ content, t, lang, source }), [content, t, lang, source])
}
