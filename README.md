# Cloud Phone

Run locally: `npm install`, then `ACCESS_PIN=4821 npm start`, and open http://localhost:3000

## Deploy on Render
1. Create an empty GitHub repo, then in this folder:
   `git init && git add . && git commit -m "Cloud phone" && git branch -M main && git remote add origin <repo-url> && git push -u origin main`
2. Render: New > Web Service > connect the repo. Runtime Node, instance type Free.
3. Build command `npm install`. Start command `npm start`.
4. Environment: `ACCESS_PIN` = 4 digits (required), `NODE_VERSION` = `22`.
5. Health check path `/healthz`. Deploy.

## Instagram on the server (needs Docker)
Instagram runs in Chromium on the server, so deploy with **Runtime: Docker** (the Dockerfile is included).
On Render this means creating a new Web Service; set `ACCESS_PIN`. Login is kept in memory only.

## What works
- Browser and Reddit (old.reddit) go through the proxy with page scripts turned off. Simple, server-rendered sites work; script-heavy sites do not.
- YouTube plays pasted video links with the official embedded player.
- X, Google and the YouTube site open in a real browser tab.

## Limits
- A PIN change and website cookies are lost when the server restarts.
- Free services sleep when idle, so the first visit is slow.
- The third wrong PIN locks for 10 s, then 15 s, 1, 2, 5, 10, 15 and 60 minutes.

## Render environment
- `TERMINAL_PASSWORD`: 12+ characters. Without it the terminal stays off. Anyone who has it controls the server and can read its keys.
- Tigris (keeps files and logins): `BUCKET_NAME`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_ENDPOINT_URL_S3=https://t3.storage.dev`
- Terminal files over 50 MB are not backed up. `apt-get` installs disappear on restart.
