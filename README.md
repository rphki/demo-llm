# Demo LLM

See what really goes to the model: a transparent LLM chat for learning, running entirely in your browser with [WebLLM](https://github.com/mlc-ai/web-llm). The user interface is in German.

**[Open the app](https://rphki.github.io/demo-llm/)**

- **The whole context, always visible.** Chat on the left; on the right the exact text the model receives, readable or as raw source, with token counts for every part.
- **Step by step.** The app stops after the search, before the model and after the answer. Search words can be changed on the way.
- **Retrieval (RAG)** from Wikipedia and a folder on your computer, plus one attached text document.
- **Switches to experiment with:** history, system prompt, grounding (only answer with a source) and spotlighting (mark foreign text against prompt injection).
- **Under the hood.** Six animations: token by token, the harness, RAG, tools, grounding, spotlighting.

The small model (Qwen3 1.7B) makes mistakes. That is part of the lesson.

## Privacy

The model runs on your device. Questions leave it only as search words when the Wikipedia switch is on. Files from your folder are read locally and never uploaded. On first use, the browser downloads the model (about 1 GB) from Hugging Face and GitHub.

## Requirements

A computer with a current Chrome, Edge, Safari (macOS 26 or later) or Firefox with WebGPU. The iPad is experimental. Phones and Android tablets get a walkthrough with prepared answers.

## Development

```sh
npm ci
npm run dev        # development server
npm test           # unit tests
npm run test:e2e   # browser tests, once before: npx playwright install chromium
npm run build      # static site in dist/
```

| Path | Content |
| --- | --- |
| `src/config.js` | Name, version, model |
| `src/engine/context.js` | Builds the text for the model |
| `src/chat/session.js` | The harness: search, context, model |
| `src/hood/flows.js` | Texts and steps of the animations |
| `src/sample/` | Example folder, questions and system prompts |

Every push to `main` is tested and published to GitHub Pages.

## License

[Apache License 2.0](LICENSE). Icon and photo are excluded, see [NOTICE](NOTICE).
