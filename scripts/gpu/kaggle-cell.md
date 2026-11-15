# Kaggle, from zero to a clip (about 6 minutes, free)

1. kaggle.com → **Create → New Notebook**.
2. Right panel: **Settings → Accelerator → GPU T4 x2** (the free quota is ~30 GPU-hours a week).
3. Paste this in the first cell and run it:

```python
!pip -q install -U diffusers transformers accelerate imageio imageio-ffmpeg
!wget -q https://raw.githubusercontent.com/<owner>/<repo>/main/scripts/gpu/render_ltx.py
!python render_ltx.py "the mascot of a studio, soft blue light, white squircle body, slow camera push in" --seconds 4
```

4. The clip lands at `/kaggle/working/output.mp4` — the **Output** tab keeps it after the session dies.

If it runs out of memory: `--width 512 --height 320 --steps 20`, or `--seconds 2` first to prove the
whole path, then go bigger. Every second of 704x480 costs about 24 frames.
