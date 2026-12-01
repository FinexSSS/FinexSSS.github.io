# People from Microsoft Rocketbox (MIT)

How the six people and their animations in `public/models/person-*.glb` and
`anims-{m,f}.glb` were made.

1. `rocketbox_get.py` downloads the six avatars (FBX plus colour and hair-alpha
   TGA textures) and eleven animations into `assets-src/rocketbox/` (not in git).
   It reads the repository tree from `rocketbox_tree.json`
   (`gh api "repos/microsoft/Microsoft-Rocketbox/git/trees/master?recursive=1"`).
2. Convert each TGA to a half-size PNG (Pillow) next to its FBX, and serve
   `convert.html` with three.js from `node_modules` (any static server; paths
   expected: `/rb/<avatar>/`, `/rb/anims/`).
3. `rb_convert.py all` drives `convert.html` in headless Chrome: three's
   FBXLoader reads each avatar, its Phong materials become glTF materials (hair
   keeps its alpha), and GLTFExporter writes a `.glb`. Animations keep bone
   rotations and the root's vertical bob only, so people walk on the spot and
   the game moves them.
4. `node scripts/optimize-models.mjs person-m15` (and the others, `anims-m`,
   `anims-f`) scales them to real heights, makes the textures WebP and trims the
   long idles to 12 s.
