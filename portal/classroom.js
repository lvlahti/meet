/* Loaded in the top-level Jitsi page after config.js and before preload. */
(() => {
    const id = location.pathname.slice(1).replace(/\/$/, '')
    if (!/^[a-f0-9]{48}$/.test(id)) {
        if (/^[a-z0-9][a-z0-9._-]{0,39}$/i.test(id) && !/^(admin|demo|index.html)$/i.test(id)) {
            location.replace('/class/' + id.toLowerCase())
        }
        return
    }
    const key = 'meet.class.' + id
    let ticket
    try { ticket = JSON.parse(sessionStorage.getItem(key)) } catch {}
    if (!ticket || !ticket.jwt || ticket.expires <= Date.now()) {
        sessionStorage.removeItem(key)
        location.replace('/class/' + id)
        return
    }
    const cfg=window.config
    let buttons
    for (const [key,value] of Object.entries(MeetSettings.normalize(ticket.config))) {
        if (key.startsWith('rights.')) continue
        if (key.startsWith('button.')) {
            const name=key.slice(7)
            buttons ??= new Set(cfg.toolbarButtons || MeetSettings.toolbar)
            if (value) buttons.add(name)
            else buttons.delete(name)
            continue
        }
        const [group,field]=(key==='prejoin'?'prejoinConfig.enabled':key).split('.')
        if (field) cfg[group]={...cfg[group],[field]:value}
        else cfg[group]=value
    }
    if (ticket.role==='participant') {
        if (!ticket.config?.['rights.audio']) cfg.startWithAudioMuted=true
        if (!ticket.config?.['rights.video']) cfg.startWithVideoMuted=true
    }
    if (buttons) {
        buttons.add('hangup')
        cfg.toolbarButtons=[...buttons]
    }
    cfg.prejoinConfig={...cfg.prejoinConfig,enabled:ticket.config?.prejoin!==false}
    cfg.hiddenPremeetingButtons??=[]
    cfg.disableDeepLinking=true
    cfg.enableWelcomePage=false
    cfg.enableClosePage=false
    cfg.toolbarConfig={alwaysVisible:true,...cfg.toolbarConfig}
    cfg.mainToolbarButtons=[['microphone','camera','desktop','raisehand'],['microphone','camera','desktop'],['microphone','camera']]
    const brand=ticket.lang==='en'?'Didar Abri':'دیدار ابری'
    Object.assign(window.interfaceConfig||{},{APP_NAME:brand,NATIVE_APP_NAME:brand,PROVIDER_NAME:brand,SHOW_JITSI_WATERMARK:false,SHOW_BRAND_WATERMARK:false,SHOW_POWERED_BY:false})
    if(ticket.name)cfg.localSubject=ticket.name
    cfg.defaultLanguage=ticket.lang==='en'?'en':'fa'
    // Jitsi reads the JWT from the fragment. It never goes in an HTTP query.
    history.replaceState(null, '', '/' + id + '#jwt=' + encodeURIComponent(JSON.stringify(ticket.jwt)))
})()
