# NYX

**Capture together. Keep every perspective.**

NYX is a collaborative event photo platform. Its first web experience combines a browser-based photo studio with the foundations for private, event-based sharing.

## NYX platform home

The `web/index.html` page is the multi-tool landing dashboard. It routes users into the dedicated Photo Studio, PixelRestore and Text Lens workspaces. The former studio is preserved at `web/studio.html`.

## Web Studio

The `web/` app brings the former SayCheeze photo booth into NYX and provides:
- Camera capture and local image upload
- Single-photo and three-frame photo-strip layouts
- Cinematic, creative and vintage effects
- Polaroid-style frames, captions and typography
- Sticker placement, undo and clear controls
- Downloadable PNG exports
- Responsive dark studio workspace

**Privacy and current scope:** Studio edits run locally in the browser. Photos are not uploaded to a NYX event gallery yet. The download action exports the finished image to the user's device.

## PixelRestore image restoration

The `tools/pixelrestore/` module brings the former Visual Artifact Removal project into NYX as **PixelRestore**. It contains:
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
