-- Enforce signed class capacity at admission, never count prejoin previews.
local util = module:require 'util'
local st = require 'util.stanza'
module:hook('muc-occupant-pre-join', function(event)
    local room, incoming = event.room, event.occupant
    if util.is_healthcheck_room(room.jid) or util.is_admin(incoming.bare_jid) then return end
    local user = event.origin and event.origin.jitsi_meet_context_user
    local limit = user and tonumber(user.capacity)
    if not limit or limit <= 0 then return end
    local count = 0
    for _, occupant in room:each_occupant() do
        if not util.is_admin(occupant.bare_jid) then count = count + 1 end
    end
    if count >= limit then
        event.origin.send(st.error_reply(event.stanza, 'cancel', 'service-unavailable'))
        return true
    end
end, 10)
