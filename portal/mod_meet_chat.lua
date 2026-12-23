-- Only chat stanzas carry a body. Keep meeting controls, polls and presence working.
local jid = require 'util.jid'
local st = require 'util.stanza'
local function check_chat(event)
    local stanza = event.stanza
    if stanza.attr.type == 'error' or not stanza:get_child('body') then return end
    local name = jid.node(stanza.attr.to)
    if not name or #name ~= 48 or not name:match('^%x+$') then return end
    local lock = io.open('/prosody-plugins-custom/chat/' .. name:lower() .. '.locked', 'r')
    if not lock then return end
    lock:close()
    event.origin.send(st.error_reply(stanza, 'cancel', 'forbidden'))
    return true
end
module:hook('message/bare', check_chat, 100)
module:hook('message/full', check_chat, 100)
