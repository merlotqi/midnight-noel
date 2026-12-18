================================================================================
                        MIDNIGHT NOEL — 3D INTERACTIVE EXPERIENCE
================================================================================

PROJECT OVERVIEW
----------------
Midnight Noel is a cinematic, interactive 3D WebGL winter wonderland built with
React, TypeScript, Tailwind CSS, Three.js, custom GLSL shaders, post-processing
bloom, and procedural Web Audio API sound synthesis. Set on a cracked frozen
alpine lake framed by snow-laden spruce woods, distant mountain ridges, and
hearthlit winter cabins, the experience centers on a luminous golden spiral
Christmas tree crowned by an 8-point crystalline star and surrounded by glowing
gift boxes and rising wishing lanterns.


KEY VISUAL & INTERACTIVE FEATURES
---------------------------------
1. Sculptural Golden Spiral Tree, Star & Glowing Gifts
   - Continuous tapered golden spiral light ribbon wrapped in thousands of
     twinkling champagne-gold stardust and 4-point diamond sparkles.
   - Seven translucent glowing gift boxes with luminous ribbons and bows
     clustered at the base of the tree, mirrored beneath the frozen lake.
   - Razor-crisp 8-point faceted crystalline star topper with clean optical
     diffraction spikes (calibrated high-threshold UnrealBloomPass for zero
     light-pollution haze).
   - Smooth morphing between Tree mode and a swirling 3D Galaxy vortex.

2. Alpine Cove Environment & Cracked Frozen Lake
   - Six-tiered sculpted snow-laden evergreen pine trees framing an intimate
     snowy cove, backed by misty layered alpine mountain ridges and two cozy
     warm-windowed winter cabins.
   - Custom GLSL cracked frozen lake shader with procedural branching frost
     fractures, dark glancing ice reflections, and live elongated golden
     shimmer reflections beneath the tree and gifts.

3. Clean Midnight Sky, Adjustable Aurora & Natural Snowfall
   - Deep midnight indigo sky dome with crisp twinkling stars and restrained
     upper-sky Aurora Borealis curtains controlled live by the Aurora slider.
   - Dual-variety procedural snowflakes (6-point crystalline flakes and soft
     depth-of-field bokeh) with independent Snowfall and Wind controls plus
     warm tree rim illumination and cursor stardust repulsion.

4. Full Camera Freedom & Photo Mode
   - Orbit Mode: Drag to rotate, right-drag to pan, scroll/pinch to zoom
     freely from close-up crystal detail out to the full alpine cove.
   - Free Cam Mode: Fly freely across the frozen lake and pine forest with
     WASD / Arrow keys, Q/E vertical elevation, Shift boost, and drag-to-look.
   - Cinematic Mode: Smooth continuous sweeping crane orbit showcase.
   - Top-Down Mode: High aerial overview of the cracked lake and spiral tree.
   - Live FOV stepper (38 deg - 82 deg) and Photo Mode (hides all HUD chrome).

5. Wishing Lanterns, Sweeping Stardust Trails & Procedural Audio
   - Instant Release Lantern action (or Spacebar) and custom Send Wish composer
     that persists wishes locally in the browser.
   - Organic backlit sky lanterns with warm flickering candle cores and curving
     golden stardust trails; click any lantern to inspect its wish in a live
     3D-tracked glass tooltip.
   - Optional Web Audio API winter wind and pentatonic music-box chimes.


KEYBOARD SHORTCUTS
------------------
  1 / 2 / 3 / 4  Switch Camera Mode (Orbit, Free Cam, Cinematic, Top-Down)
  W A S D / Q E  Fly in Free Cam mode (hold Shift to move faster)
  Space          Release a glowing sky lantern with golden stardust trail
  P              Toggle Photo Mode (clean fullscreen view)
  H              Collapse / expand bottom controls dock
  Esc            Dismiss modals, tooltips, or exit Photo Mode


RUNNING & BUILDING LOCALLY
--------------------------
  npm install    Install dependencies
  npm run dev    Start local development server on port 3000
  npm run build  Build optimized production bundle
  npm run lint   Run TypeScript type checking
================================================================================
