# Forma JS

Launch Start Forma.cmd and keep the launcher window open. Describe your simulation and click Simulate. The new local model, formajs, writes JavaScript. Open Code to follow generation or edit the result. Run code starts your edits from time zero. Save downloads a plain text copy. Load a previous script by pasting its text into the editor. Stop terminates the worker. The 3D designer and 2D models are still available from the header.

The QuickJS runtime runs the program in a separate browser worker. It exposes arithmetic, state, functions, loops, keyboard and pointer input, drawing commands, a local mesh library and waterStep. It has no host filesystem, network, shell or DOM bindings. Each frame has a time budget and a 32 MiB JavaScript heap limit. Long loops, large meshes and very heavy scenes can be interrupted. Code can be wrong even when it runs. Check assumptions and units before using any results.

## Model and data notes

- The local Models.zip contains 4,812 GLB files from the [Kenney asset library](https://github.com/shorepine/kenney) with their textures. Keep this zip beside the launcher. The program searches by name and offers relevant IDs to the model. The Code panel also lets you search and insert a model call manually.
- The training source was the [WaterDrop validation split](https://storage.googleapis.com/learning-to-simulate-complex-physics/Datasets/WaterDrop/valid.tfrecord) from [Learning to Simulate](https://github.com/google-deepmind/deepmind-research/tree/master/learning_to_simulate). It was used as training data here and cannot serve as an independent benchmark. A separate least-squares predictor was fit to 17,025,957 particle transitions. It approximates one 0.0025-second velocity update from planar position and velocity. It does not model liquid pressure, viscosity or neighbors. The Water predictor demo adds its own boundary response.
- The language model fine-tune adjusted 2,560 final normalization weights using 92 code statements based on mesh IDs and dimensions plus 48 based on water motion. Another 20 statements were reserved for checkpoint selection. Sampled-token loss on these fell from 0.5000 to 0.4635. This measures short statement prediction only. The model did not learn geometry directly from raw vertices or train on millions of complete programs.

# Forma 3D generation

Run Start Forma.cmd. Type a prompt and press Simulate. Local generation can take a minute or more. Use Design to inspect, edit, save or load a scene. The original 2D tools remain under 2D & models.

## How to get useful results

Name the subject, describe how its parts fit together, and specify the motion. For example, try “An hourglass made from a single gold parametric surface, rotating slowly around the Y axis above a studio floor.” For interacting bodies, specify initial positions and a force, such as “Four beads in zero gravity. Start them in a line and apply acceleration toward the center with damping.”

Mass zero follows a prescribed path. Positive mass uses rigid body integration, gravity, contacts and generated acceleration. Objects use approximate collision shapes derived from their initial geometry. Visual deformation does not rebuild collision shapes. The program checks syntax and limits complexity but cannot verify that formulas accurately describe the requested phenomenon. The scene editor explains the expression variables.

## Model and training

The local Ollama model formacraft is a derivative of the earlier Qwen3 4B Instruct scene model. This pass adjusted 2,560 final normalization weights with the remaining layers frozen. It used packed short field exercises, not full scene demonstrations. The training split contained 114 vertex counts, 87 mass estimates for a one-liter sample, 41 colors, 22 accelerations, 14 surfaces, 7 positions and 6 rotations.

The other 40 exercises were used to select the checkpoint. Sampled-vocabulary cross-entropy fell from 2.0067 to 1.9384 on this validation split. These values are a diagnostic for short field completion. They do not measure scene realism or the accuracy of physics.

## Data sources

- [Polyhedra](https://www.npmjs.com/package/polyhedra) provided names and vertex counts derived from George W. Hart’s mathematical records. The renderer generates its own surfaces.
- [Periodic Table JSON](https://github.com/Bowserinator/Periodic-Table-JSON) provided elemental densities.
- [Color names](https://github.com/meodai/color-names) provided 48 sampled names and hex values out of 32,007 downloaded rows.
- Motion and surface exercises were generated locally from mathematical formulas.


## Tested runs and limitations

Use the replay menu to view saved programs without waiting for inference. Typing a new prompt requests fresh JavaScript. The app adds scene-specific instructions for common prompts. New generations can differ.

- Solar system uses generated circular orbits with compressed sizes and time scales. Forma draws guides around the Sun.
- City traffic uses the generated grid with corrected dimensions, deterministic towers, road placement and vehicle wrapping. It illustrates traffic rather than urban planning.
- Dam spillway uses a generated particle jet with corrected depth spread, added banks and spray. Water levels stay fixed. This is an animation of flow, not an engineering model.
- Pendulum uses a corrected plane and length and the small-angle formula.
- World War III is a fictional visualization. The model writes a time and tension controller. Forma supplies the 3D globe, aircraft, fleets and routes. Colors, movements and values are invented. The replay has a bounded cycle. Use Ceasefire or hold C. Map outlines are from Natural Earth, public domain.

Map data source [Natural Earth 1:110m countries](https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_admin_0_countries.geojson).
