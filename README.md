# NYX

**Capture together. Keep every perspective.**

NYX is a collaborative event photo platform. Its first web experience combines a browser-based photo studio with the foundations for private, event-based sharing.

## NYX platform home

The `web/index.html` page is the multi-tool landing dashboard. It routes users into Pixel Restore, Photobooth, Storage and TEA, a local visual-direction moodboard workspace. The former studio is preserved at `web/studio.html`.

## Web Studio

The `web/` app brings the former SayCheeze photo booth into NYX and provides:
- Camera capture, local image upload and front/rear camera switching
- Built-in Text Lens OCR for reading images, classifying document content, extracting useful fields and copying recognized text
- Capture timer (3, 5 or 10 seconds) and flash overlay
- Single-photo and three-frame photo-strip layouts
- 12 editorial and creative filters, plus Surprise Me
- Polaroid-style frames, captions, stickers and adjustments
- Local favorites gallery with download and delete controls
- PNG/JPG export and responsive dark studio workspace

**Privacy and current scope:** Studio edits run locally in the browser. Photos are not uploaded to a NYX event gallery yet. The download action exports the finished image to the user's device.

## TEA — visual direction studio

TEA is a browser-local moodboard workspace for collecting image references and field notes. It extracts a five-colour palette from the first image, generates creative briefs, saves board items in IndexedDB and exports the board as a PNG. Images remain in the current browser profile; they are not uploaded to NYX.

## Text Lens — contextual OCR

Text Lens runs Tesseract.js in the browser, then applies a local document-understanding layer to the recognized text. It can:
- Classify likely content types such as invoices, receipts, contact cards, schedules, study notes, forms, emails and general documents.
- Extract emails, links, phone numbers, dates, times, money amounts, percentages and reference identifiers.
- Infer likely label-to-value relationships (for example, invoice date, recipient and total) from nearby text.
- Identify probable headings, list items, paragraph blocks and table-like rows.
- Produce a concise evidence-based summary, key facts, OCR confidence indicator and suggested next steps.
- Preserve the extracted text for copying and review.

**Privacy and model scope:** OCR and contextual analysis run locally in the browser; images are not sent to an AI API. The current intelligence layer uses deterministic contextual rules and OCR confidence, not a hosted generative-AI model. Extracted values can be wrong when the source image is unclear, so verify important details against the original.

## PixelRestore image restoration

The browser-based Pixel Restore workspace provides local enhancement, authorised mark repair, a draggable before/after comparison and PNG/JPG export. The separate `tools/pixelrestore/` module brings the former Visual Artifact Removal project into NYX as **PixelRestore**. It contains:
- OpenCV denoising, deblocking, sharpening and mask-based inpainting
- Optional user-supplied ONNX super-resolution and inpainting models
- Streamlit before/after workspace and PNG/ZIP export
- CLI batch processing and PSNR/SSIM metrics
- Synthetic-image tests; pretrained model weights are not bundled

Run it from the module directory with `pip install -r requirements-dev.txt`, optionally install `requirements-ui.txt`, then `streamlit run app.py`. See [PixelRestore documentation](tools/pixelrestore/README.md).

PixelRestore is a local Python tool today; it is not yet hosted inside the static NYX web studio. The migration preserves the source code and gives it a single repository home without claiming a deployed integration.

## Event platform foundation

The Go API prototype provides event creation, invite-code joining and participant-scoped event reads. The current JSON store and participant token are prototype-grade; production authentication, durable database storage, photo uploads, live gallery updates and deployment hardening are not yet complete.

## Publish the NYX web studio

The `Deploy NYX Studio` workflow checks the studio JavaScript and attempts to enable GitHub Pages on its first run. The workflow was updated to request Pages enablement automatically after the previous run failed because no Pages site existed.

After the next push to `main` or a manual workflow run, verify that the deployment job completes and that its published URL loads. If GitHub refuses automatic enablement, open **Settings → Pages**, select **GitHub Actions** as the source, then rerun the workflow. A successful CI check alone does not mean the site is deployed.

The deployment workflow checks the studio JavaScript and publishes the contents of `web/`. Until the Pages setting is enabled and a deployment succeeds, do not treat the new entry page as publicly live.

## Run the NYX web studio locally

Serve the `web/` directory with any static web server. Camera access requires HTTPS or localhost.

Run the Go API with:

```bash
go run ./cmd/nyx
```

See [API workflow](docs/workflow.md), [architecture](docs/architecture.md) and [feature status](docs/features.md).

## Roadmap

1. Connect studio exports to private NYX event uploads.
2. Add participant identity and invite/QR join flows.
3. Add a shared event gallery with real-time updates.
4. Add durable object storage and production authentication.


## NYX Storage — private cloud memories

The Storage workspace is a browser client for a private Supabase Storage bucket. It supports email magic-link sign-in, image/video uploads, a signed-URL memory grid, search by filename, photo/video filters, newest/oldest/name sorting, refresh and delete. Objects are stored under each authenticated user's own ID folder; the bucket is private and Row Level Security policies isolate accounts.

### One-time setup

1. Create or choose a Supabase project for NYX.
2. In the Supabase SQL Editor, run [supabase/nyx-storage.sql](supabase/nyx-storage.sql).
3. In **Authentication → URL Configuration**, add the deployed NYX Storage page URL to the allowed redirect URLs.
4. Copy the project URL and publishable/anon key into `web/storage-config.js`. This key is designed to be public; never put a service-role key in the browser.
5. Deploy the `web/` directory with GitHub Pages and open `storage.html`.

The starter bucket accepts supported image/video MIME types up to 100 MB per file. This is a starter cap, not unlimited storage. Supabase plan storage, bandwidth and project limits still apply. For larger videos, the next upgrade should be resumable TUS uploads; for a genuinely scalable consumer product, add quotas/billing, deletion/retention controls, backup strategy and storage-cost monitoring before promising unlimited capacity.

**Important:** Storage is not live until a real Supabase project is configured and the SQL setup is run. The public frontend contains placeholders only. No cloud files are uploaded until the user configures the project and signs in.
