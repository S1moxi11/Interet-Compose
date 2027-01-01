"""Fabrique les images 3D du jeu dans public/assets/.

    blender --background --factory-startup --python tools/blender/render.py -- [nom…]

Sans nom, tout est rendu. La variable GAME_DRAFTS envoie les images dans un autre dossier.
"""

import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

from cars import CARS, render_car  # noqa: E402
from places import PLACES, render_place  # noqa: E402
from studio import reset  # noqa: E402

RENDERERS = {name: render_car for name in CARS} | {name: render_place for name in PLACES}

names = (sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []) or list(RENDERERS)
folder = os.environ.get("GAME_DRAFTS") or os.path.join(HERE, "..", "..", "public", "assets")

for name in names:
    reset()
    RENDERERS[name](name, os.path.abspath(os.path.join(folder, f"{name}.webp")))
    print(f"Rendu : {name}.webp")
