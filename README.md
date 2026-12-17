# Local Diff Vault

![Local Diff Vault Banner](./assets/banner.svg)

**100% Offline Smart Text, JSON, Code & `.env` Diff Workbench + Automatic Secret Shield + Interactive Hunk Merger — zero build, zero CDNs, zero bytes sent over the network.**

Developers paste production `.env` configs, API payloads, and proprietary source code into random online diff websites every day. **Local Diff Vault** runs completely inside your browser with pure vanilla JavaScript — open your DevTools Network tab and verify **0 outgoing requests**.

---

## Zero-Network Privacy Guarantee

- **Zero External Requests:** No CDNs, no Google Fonts, no analytics, no telemetry, no remote APIs.
- **Air-Gapped Ready:** Download the folder or save `index.html`, `styles.css`, `diff-engine.js`, and `app.js` locally and run it completely offline on a plane or inside a restricted VPC.
- **Auto-Mask Secrets Before Export:** When sharing a `.patch` file or merged config in Slack/GitHub/Jira, keep **Auto-Mask Secrets Before Export** enabled to automatically scrub matched credentials into clean `[REDACTED:...]` placeholders.

---

## Key Capabilities

### 1. Myers Line-Level + Intraline Token Diffing
- Implements Eugene Myers' `O(ND)` shortest-edit-script algorithm with common prefix/suffix trimming so large files diff smoothly without freezing the tab.
- Paired modified lines automatically run an **intraline token diff**, highlighting the exact changed value inside each line (`PORT=8080` → `PORT=8443`).

### 2. Smart Pre-Processors
- **Smart JSON Canonicalize:** Recursively sorts every nested JSON object's keys lexicographically and pretty-prints both sides before diffing. Turn noisy 200-line reordered API payload diffs into the 2 real value changes in one click.
- **Sort Lines:** Ideal for `.env` files, dependency lists, allowlists, and CSV exports.
- **Ignore Whitespace** & **Ignore Case:** Focus on semantic changes without formatting noise.

### 3. Secret & PII Shield Scanner
Continuously scans both panes locally in real time and surfaces a live shield banner showing exact counts detected across:

| Pattern | Detection Scope | Auto-Mask Placeholder |
| --- | --- | --- |
| AWS Access Key | `AKIA...` / `ASIA...` (20-char keys) | `[REDACTED:AWS_ACCESS_KEY]` |
| GitHub Token | `ghp_`, `gho_`, `ghu_`, `ghs_`, `ghr_`, `github_pat_` | `[REDACTED:GITHUB_TOKEN]` |
| Stripe API Key | `sk_live_`, `sk_test_`, `pk_live_`, `rk_...` | `[REDACTED:STRIPE_KEY]` |
| AI API Key | `sk-proj-...`, `sk-ant-api...`, `sk-...` | `[REDACTED:AI_API_KEY]` |
| JWT | Standard 3-segment Base64URL `eyJ...` tokens | `[REDACTED:JWT]` |
| Private Key Header | `-----BEGIN ... PRIVATE KEY-----` | `[REDACTED:PRIVATE_KEY_HEADER]` |
| Email Address | Standard RFC-style email addresses | `[REDACTED:EMAIL]` |

### 4. Split, Unified & Interactive Merge Modes
- **Split View (Side-by-Side):** Dual code gutters, synchronized rows, intraline highlights.
- **Unified View:** Classic dual line-number unified diff with intraline marks.
- **Interactive Hunk Merger:** Click **Keep Left**, **Keep Right**, or **Keep Both** per hunk (or bulk **All Left / All Right**) and immediately copy or download the live merged file.
- **Standard `.patch` Export:** Generates Git-compatible unified patches (`--- a/...`, `+++ b/...`, `@@ -l,c +r,c @@`) with 3 lines of context.
- **Productivity Touches:** Drag-and-drop files onto either pane, Swap Sides, Prev/Next Change jumper, Light/Dark themes, and 3 built-in realistic presets (`.env`, Reordered JSON, Code Refactor).

---

## Quick Start & GitHub Pages Deploy

### Run Locally
Open `index.html` directly in any modern browser, or start any static server:

```bash
npx serve .
# or
python3 -m http.server 8080
```

### Deploy Free on GitHub Pages
1. Push this repository to GitHub (the included `.nojekyll` file ensures GitHub Pages serves static assets directly).
2. Navigate to **Settings → Pages**.
3. Under **Source**, choose **Deploy from a branch**, select `main` and `/ (root)`, and click **Save**.
4. Your private offline diff workbench is live at `https://<username>.github.io/local-diff-vault/`.

---

## Project Structure

```text
local-diff-vault/
├── index.html          # Workbench markup, drag-and-drop editors & Secret Shield bar
├── styles.css          # High-contrast precision Light/Dark diff styling
├── diff-engine.js      # Myers diff, intraline diff, JSON canonicalizer, Secret Shield & patcher
├── app.js              # Interactive Split / Unified / Merge controller
├── assets/
│   └── banner.svg      # Bespoke split-diff & geometric lock SVG banner
├── .nojekyll
├── .gitignore
├── LICENSE
└── README.md
```

## License

MIT © 2026 Local Diff Vault Contributors. See [LICENSE](./LICENSE).
