/* Loaded in the top-level Jitsi page after config.js and before preload. */
(() => {
    const id = location.pathname.slice(1)
    if (!/^[a-f0-9]{48}$/.test(id)) return
    const key = 'meet.class.' + id
    let ticket
    try { ticket = JSON.parse(sessionStorage.getItem(key)) } catch {}
    if (!ticket || !ticket.jwt || ticket.expires <= Date.now()) {
        sessionStorage.removeItem(key)
        location.replace('/class/' + id)
        return
    }
    const { prejoin, ...options } = ticket.config
    Object.assign(window.config, {
        startWithAudioMuted: !!options.startWithAudioMuted,
        startWithVideoMuted: !!options.startWithVideoMuted,
        startLowBandwidthMode: !!options.startLowBandwidthMode,
        requireDisplayName: !!options.requireDisplayName,
        defaultLanguage: ticket.lang === 'en' ? 'en' : 'fa',
        prejoinConfig: { ...window.config.prejoinConfig, enabled: !!prejoin }
    })
    // Jitsi reads the JWT from the fragment. It never goes in an HTTP query.
    history.replaceState(null, '', '/' + id + '#jwt=' + ticket.jwt)
})()
