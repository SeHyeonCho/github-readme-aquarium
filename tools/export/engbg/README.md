# Engine backgrounds

The water inside each tank (`back/{tier}-{theme}-{water}_back.png`, 248×136) was rendered with a CPU port of
the scene engine from [pixelcore](https://github.com/xikhar/pixelcore) (commit 8c77ab4, MIT, © 2026 Shikhar;
see `LICENSE.pixelcore`). Only the rendered pictures live here; no pixelcore code ships in the Worker.

`masks/imask_{tier}.npy` marks the water pixels (248×136 bool). `export_assets.py` pastes the picture over those
pixels after drawing the card and tank, before it cuts the decor layers and the USER NOT FOUND / CHANGING THE WATER
cards, so every generated module matches the new water. The port and its scene briefs are kept with the design
sources (`design-src/pixelcore/`), not in this repo.
