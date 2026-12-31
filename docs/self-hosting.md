# Self-hosting

`docker-compose.yml` runs the app, PostgreSQL, Redis and LiveKit on one server. It is written for [Dokploy](https://dokploy.com), whose proxy provides HTTPS. For another proxy, replace the external `dokploy-network` with the network your proxy uses.

## Before you start

You need two domains pointing at the server, for example `meet.example.com` for the app and `livekit.example.com` for LiveKit.

Browsers send audio and video directly to LiveKit, not through the proxy. Open these ports in the server's firewall **and** your hosting provider's:

| Port | For |
|---|---|
| 7882/udp | Audio and video |
| 7881/tcp | Audio and video where UDP is blocked |

## Deploy

1. Create a Compose application in Dokploy from this repository.
2. Fill in every setting from [`.env.self-hosted.example`](../.env.self-hosted.example) under **Environment**. Generate each secret separately:

   ```bash
   openssl rand -hex 32
   ```

3. Route the app domain to `app` port 3000, and the LiveKit domain to `livekit` port 7880. Turn on HTTPS for both.
4. Deploy. The app applies database migrations before it starts.

`NEXT_PUBLIC_LIVEKIT_URL` and `BETTER_AUTH_URL` are built into the image, so rebuild after changing either.

## Check it

1. `https://meet.example.com/health/ready` returns `{"status":"ready"}`.
2. Start a meeting, then join it from a phone **on mobile data**. This is the test that finds closed ports.
3. Check that you can see and hear each other, that captions appear in Chrome, and that the transcript opens after you end the meeting.

If the phone joins but has no video, port 7882/udp is closed or LiveKit has announced the wrong address. In that case, set `rtc.node_ip` to the server's public address in `docker-compose.yml`.

## Back up

Accounts, meetings and transcripts are all in PostgreSQL. Redis holds nothing worth keeping. Nothing is backed up until you schedule it:

```bash
docker compose exec -T postgres pg_dump -U samjho -Fc samjho > samjho-$(date +%F).dump
```

To restore into an empty database:

```bash
docker compose exec -T postgres pg_restore -U samjho -d samjho --clean --if-exists < samjho-2026-12-31.dump
```

## Upgrade

Back up, then redeploy. Migrations run on start. To go back, redeploy the previous version and restore the backup if the new version changed the database.

## Limits

- **Strict networks.** Some offices block both ports above. Supporting them needs [TURN over TLS](https://docs.livekit.io/home/self-hosting/deployment/), which is not set up here.
- **One app instance.** Request limits are counted in memory.
- **Behind a second proxy such as Cloudflare**, all visitors appear to share a few addresses and may hit the request limits together. Limits use the last address in `X-Forwarded-For`.
