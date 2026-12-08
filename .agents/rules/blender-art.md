# Rule: Blender 3D, 2D Art & Export Hygiene

- **Style Lock:** Match `VISION_CANON.md` (soft, pastel, low-poly). Never ship gritty, high-noise, or photorealistic assets.
- **Pipeline Selection:**
  - Use **Headless Blender CLI** (`blender --background --python <script.py>`) for repeatable procedural meshes, batch cleanup, baking, preview renders, and `.glb` export.
  - Use **Blender MCP** only for single-worker interactive passes—NEVER run parallel `/swarm` workers against one live Blender MCP server.
  - Use **Gemini image generation** for stylized textures/skyboxes/illustrative UI plates, and **SVG / Pillow / ImageMagick** for crisp HUD icons and alpha cleanup.
- **GLB Export Hygiene:** Consistent real-world scale, applied transforms, predictable ground pivot (bottom-center for props/characters), stripped helper objects/cameras/lights, verified outward normals & UVs, glTF PBR slots (`sRGB` base color, non-color normal/roughness/metallic/AO). Default budgets: <= 2K hero / <= 1K props.
- **Mandatory Visual Self-Check:** Never ship a blind export. Render a 3/4 + silhouette preview PNG via Blender and visually inspect all 3D renders and 2D PNGs before finishing.
- **Disk Hygiene (Grok Bot Cloud Cap):** Archive clean `.blend`/generator scripts in `art_src/` and game-ready exports in `assets/`, and delete bulky temporary render frames/caches before exiting to keep disk usage well under 100 GB.
