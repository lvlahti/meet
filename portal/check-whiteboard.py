"""Check the WebSocket-only Engine.IO endpoint without joining a room."""
import base64
import hashlib
import json
import os
import socket
import ssl
import sys
import time

HOST = 'meet.lvlahti.ir'


def probe(port, tls=False):
    key = base64.b64encode(os.urandom(16)).decode()
    request = (
        'GET /socket.io/?EIO=4&transport=websocket HTTP/1.1\r\n'
        f'Host: {HOST}\r\nOrigin: https://{HOST}\r\n'
        'Upgrade: websocket\r\nConnection: Upgrade\r\n'
        f'Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: {key}\r\n\r\n'
    )
    with socket.create_connection(('127.0.0.1', port), timeout=5) as raw:
        conn = ssl.create_default_context().wrap_socket(raw, server_hostname=HOST) if tls else raw
        with conn, conn.makefile('rb') as stream:
            conn.sendall(request.encode())
            status = stream.readline(4096).decode('latin1').strip()
            if status.split()[1:2] != ['101']:
                raise ValueError(status or 'missing HTTP upgrade response')
            headers = {}
            for _ in range(64):
                line = stream.readline(8192)
                if line == b'\r\n':
                    break
                name, value = line.decode('latin1').split(':', 1)
                headers[name.lower()] = value.strip()
            guid = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11'
            accept = base64.b64encode(hashlib.sha1((key + guid).encode()).digest()).decode()
            if headers.get('sec-websocket-accept') != accept:
                raise ValueError('invalid WebSocket handshake')
            opcode, length = stream.read(2)
            if opcode != 0x81 or length >= 127:
                raise ValueError('expected Engine.IO text frame')
            if length == 126:
                length = int.from_bytes(stream.read(2), 'big')
            packet = stream.read(length)
            if not packet.startswith(b'0{') or not json.loads(packet[1:]).get('sid'):
                raise ValueError('missing Engine.IO session')
            conn.sendall(b'\x88\x80' + os.urandom(4))


if __name__ == '__main__':
    tls = '--nginx' in sys.argv
    target = 'Nginx HTTPS' if tls else 'Jitsi web'
    for attempt in range(6):
        try:
            probe(443 if tls else 13101, tls)
            print(f'Whiteboard WebSocket OK ({target})')
            break
        except (OSError, ValueError, AttributeError) as exc:
            if attempt == 5:
                sys.exit(f'Whiteboard WebSocket failed ({target}): {exc}')
            time.sleep(2)
