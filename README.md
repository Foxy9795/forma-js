# Forma JS

Forma generates JavaScript for interactive 3D simulations and runs it locally in an isolated QuickJS worker. The replay menu includes a solar system, city traffic, a dam spillway and a pendulum.

## Run on Windows

Install Python 3 and Ollama. Double-click **Start Forma.cmd** to open the studio. Saved replays run without an AI model. For fresh prompt generation, run this command in the repository directory:

    ollama create formajs -f Modelfile

The supplied Modelfile uses Qwen3 4B Instruct as a fallback. The original fine-tuned weights are not included. The separate 2D and 3D designer modes have their own optional local model dependencies.

See [Guide.md](Guide.md) for controls, data sources and simulation limitations. The checked-in HTML is ready to run. To rebuild the main studio, run `npm ci` and then `node jsbuild.cjs` from the source directory.

Mesh assets come from the CC0 Kenney library. The globe uses public-domain Natural Earth outlines. Third-party code retains its bundled notices.

![Forma city simulation](City.png)
