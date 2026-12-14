# Always-on hosting (Oracle Cloud Always Free)

The app runs on one small Linux VM with Docker: PostgreSQL, WildFly and
[Caddy](https://caddyserver.com) for HTTPS. Every push to `main` redeploys it
through the **Deploy** GitHub Actions workflow.

```
GitHub (push to main) --SSH--> VM: git pull + docker compose up --build
Browser --HTTPS--> Caddy :443 --> WildFly :8080 --> PostgreSQL
```

## One-time setup

1. **Create the VM.** In the Oracle Cloud console: *Compute > Instances > Create*.
   - Image: **Canonical Ubuntu 24.04**.
   - Shape: **Ampere > VM.Standard.A1.Flex**, 2 OCPU / 12 GB (up to 4 / 24 is free).
     If it says *out of capacity*, try another availability domain or try again later.
   - Networking: keep *Assign a public IPv4 address* on.
   - SSH keys: *Generate a key pair* and download the **private key**.
2. **Open the web ports.** On the instance page, open its subnet's *Default
   Security List* and add two ingress rules: source `0.0.0.0/0`, TCP, destination
   port `80`, then the same for `443`.
3. **Run the setup script.** From PowerShell on your PC:
   ```
   ssh -i C:\path\to\ssh-key.key ubuntu@<public-ip>
   curl -fsSL https://raw.githubusercontent.com/Asttr0/impeccable-board/main/deploy/setup-vm.sh | bash
   ```
   It installs Docker, opens the VM firewall, clones the repo to
   `/opt/impeccable-board`, writes `.env` with a random database password and
   builds the app. At the end it prints the live address,
   `https://<ip-with-dashes>.sslip.io`.
4. **Turn on auto-deploy.** In GitHub: *Settings > Secrets and variables > Actions*,
   add these repository secrets:
   - `DEPLOY_HOST`: the VM's public IP
   - `DEPLOY_USER`: `ubuntu`
   - `DEPLOY_SSH_KEY`: the whole private key file from step 1, including the
     `BEGIN`/`END` lines
   - Optional, `DEPLOY_KNOWN_HOSTS`: the line the setup script printed under
     that name. It pins the server's identity; without it deploys still work.

   Then run *Actions > Deploy > Run workflow* once to check it.

## Day to day

- Merge into `main` and the site updates a few minutes later. Watch it under *Actions > Deploy*.
- Logs: `cd /opt/impeccable-board && docker compose -f compose.yaml -f deploy/compose.prod.yaml logs -f`
- Redeploy by hand: `bash /opt/impeccable-board/deploy/deploy.sh`
- Own domain: point a DuckDNS (or any) name at the IP, change `SITE_ADDRESS` in
  `/opt/impeccable-board/.env`, then redeploy. Caddy fetches the new certificate.

Oracle may reclaim Always Free VMs that stay almost idle for 7 days. Upgrading the
account to *Pay As You Go* keeps the same free limits and stops that.
