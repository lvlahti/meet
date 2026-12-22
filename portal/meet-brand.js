(() => {
 const root=document.documentElement
 const icon=document.createElement('link')
 icon.rel='icon'
 icon.type='image/svg+xml'
 document.head.append(icon)
 window.meetBrand=light=>{
  const theme=light?'light':'dark'
  if(root.dataset.meetBrand===theme)return
  root.dataset.meetBrand=theme
  const url='/meet.svg#'+theme
  root.style.setProperty('--meet-mark','url("'+url+'")')
  icon.href=url
  const cfg=window.config
  if(cfg)cfg.defaultLogoUrl=url
  if(window.interfaceConfig)Object.assign(window.interfaceConfig,{
   DEFAULT_LOGO_URL:url,DEFAULT_WELCOME_PAGE_LOGO_URL:url,JITSI_WATERMARK_LINK:'/',BRAND_WATERMARK_LINK:'/'
  })
 }
 window.meetBrand(localStorage.theme==='light')
})()
