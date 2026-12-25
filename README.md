# Bash Empire website

Single-page static site. Everything that gets published lives in `site/`.

## Deploy with GitHub Pages

1. In the repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
2. Merge into `main`. The workflow in `.github/workflows/pages.yml` publishes the site.

The workflow replaces `__SITE_URL__` with the Pages address in the canonical tag, Open Graph tags, `robots.txt`, and `sitemap.xml`.

## Connect the intake form to n8n

1. Create a Webhook node with method `POST`.
2. In its options, set **Allowed Origins (CORS)** to the site's origin (for example `https://example.com`).
3. Activate the workflow and paste the Production URL into `WEBHOOK_URL` at the top of `site/main.js`.

The payload is JSON with `business_name`, `contact_email`, `website_url`, `service_type`, and `project_notes`.

The webhook address is visible to anyone who views the site. Add filtering or rate limiting in n8n or in front of it.

## Preview locally

Serve the `site/` folder with any static server, for example:

```
python -m http.server 8000 --bind 127.0.0.1 --directory site
```

## Before launch

- Check the service descriptions, FAQ answers, and footer privacy and terms notes.
- `robots.txt` is only read at a domain root, so it has no effect on a `user.github.io/repo` address. It applies once a custom domain is set.
