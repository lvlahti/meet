# Meet on one domain

For the existing Nginx deployment on meet.lvlahti.ir, use these commands from the portal directory. The first stage starts Jitsi on loopback and publishes UDP 10000. It does not change the active Nginx site.

~~~bash
git pull --ff-only
sudo bash jitsi.sh 89.33.103.18
sudo bash jitsi.sh status
~~~

The script uses a pinned docker-jitsi-meet release. The web image uses this fork's root index.html and the native Jitsi client. The /admin and /class/<id> pages render via the same Jitsi entry using Nginx SSI. Node handles credentials, SQLite and JWT signing behind the existing proxy. Keep .runtime private. Never publish .env, JWTs, browser address fragments or raw Docker logs. Storage and tmp directories are writable by UID 1000 under the private runtime directory.

After the stage checks pass and all four services remain running, run the following during a maintenance window. The API restarts and admin sessions expire.

~~~bash
sudo bash activate.sh
~~~

The activation script targets the original site file from this installation. It saves the previous Nginx and environment files in .runtime and preserves Certbot settings. It will stop on an unexpected proxy block. For rollback use the following.

~~~bash
sudo bash activate.sh rollback
sudo bash jitsi.sh stop
~~~

To update, pull then repeat stage and activation. Keep the same checkout, volume and .runtime directory. The initial advertised IP persists in .runtime/jitsi.env. If the public IP changes, update JVB_ADVERTISE_IPS there. Run node test.mjs and node test-classroom.mjs with Node 24 to check API and native handoff.

Before inviting users, test a host and a participant from independent browsers, then a third user on a different network to exercise the bridge. Confirm only the host moderates and rejecting the wrong password works. Share the class link from the dashboard only. The native room URL can contain a signed token. Presenter is currently a member in Jitsi. The movable demo panels at /demo#class are not yet the native video layout.

Deployment references
- https://github.com/jitsi/docker-jitsi-meet/releases/tag/stable-11509-2
- https://jitsi.github.io/handbook/docs/devops-guide/devops-guide-docker/

## Updating the integrated deployment

From portal, run git pull --ff-only then sudo bash update.sh during a maintenance window. This rebuilds both the Jitsi frontend and the API, checks the class routes and restarts the admin session.

Class overrides are validated on save. Default values inherit the server settings. Toolbar controls are preferences, not authorization. Enabling a control does not provision Jibri, Jigasi, whiteboard or file storage. Access history measures issued tickets, not attendance. Disabling or deleting a room blocks new tickets, not already issued tokens.

## Defaults and class settings

Use Class defaults for site-wide preferences. Unset room values inherit these defaults at ticket issuance. Guest access is copied only when creating a room. Existing explicit values take priority. If a single frame-rate bound conflicts with an inherited bound the explicit value takes priority. Changes are applied at the next authenticated join. UI preferences are not server permission checks.

The admin view shows configuration signals from the public config.js file. These are not live health or end-to-end checks. Use sudo bash update.sh --whiteboard to opt into the shared board backend. This persists across updates, enables the web proxy at /socket.io/ and adds no new host port. This endpoint is not protected by class passwords. Do not enable it on deployments that require that isolation. Use sudo bash update.sh to update without opting in. For an existing board installation, remove .runtime/whiteboard.enabled and rerun the normal update to disable the proxy, then stop the unused whiteboard container. Server recording/streaming, external transcription, collaborative documents and file storage require additional provisioning.
