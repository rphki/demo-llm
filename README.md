# Demo LLM

See what a language model really receives and how that becomes an answer. Demo LLM is a transparent chat
for learning: a small model runs entirely in your browser, and next to the chat you can read every
character it gets.

**[Open the app](https://rphki.github.io/demo-llm/)**: free, nothing to install, in English and German.

> **Desktop computers only.** Demo LLM does not run on phones or tablets.

[![Demo LLM paused before the model answers: the chat on the left, on the right the complete context with token counts for system prompt, search result and question](docs/screenshots/chat.webp)](docs/screenshots/chat.webp)

## What you can see and try

- **The whole context.** The exact text the model receives, readable or raw, with token counts for every
  part. You can watch it grow with every question.
- **Step by step.** The app stops after the search, before the model and after the answer. You can change
  the search words on the way.
- **Looking things up (RAG).** The app searches Wikipedia and a folder on your computer. You can also
  attach one text document.
- **Switches to experiment with.** Turn the history off and the model forgets. Edit the system prompt.
  *Sources only* (grounding) prevents made-up answers, *Mark foreign text* (spotlighting) helps against
  prompt injection.
- **Under the hood.** Six animations show how text is generated token by token and what the harness, RAG,
  tools, grounding and spotlighting do.

[![Animation of RAG: the model computes, shown as flickering blue squares, and the answer appears word by word in the result box](docs/screenshots/under-the-hood.webp)](docs/screenshots/under-the-hood.webp)

The model is small and makes mistakes. That is intended: you learn most from watching it fail.

## Requirements

- A computer with a current Chrome, Edge or Firefox, or Safari on macOS 26 or later. The browser has to
  support WebGPU.
- About 1 GB of free space. The model is downloaded once and then stored in your browser.

## Privacy

The model runs on your computer. Your questions stay there, unless you turn on the Wikipedia search, which
sends the search words to Wikipedia. Files from your folder are only read locally. The model files come from
Hugging Face and GitHub.

## Development

Demo LLM is built with [WebLLM](https://github.com/mlc-ai/web-llm), [Qwen3 1.7B](https://huggingface.co/Qwen/Qwen3-1.7B),
Preact and Vite.

```bash
npm ci
npm run dev        # development server
npm test           # unit tests
npm run test:e2e   # browser tests, once before: npx playwright install chromium
npm run build      # static site in dist/
```

| Path | Content |
| --- | --- |
| `src/config.js` | Name, version and model |
| `src/engine/context.js` | Builds the text for the model |
| `src/chat/session.js` | The harness: search, context, model |
| `src/hood/flows.js` | Steps of the animations |
| `src/i18n/` | All texts in German and English |
| `src/sample/` | Example folder, questions and system prompts |

Add `?lang=en` or `?lang=de` to the address to open the app in a certain language. The tests replace the
model with prepared answers. Every push to `main` is tested and published to GitHub Pages.

## Contributing

Bug reports and ideas are welcome as [issues](https://github.com/rphki/demo-llm/issues). Pull requests are
not accepted, but you are free to fork the project. See [CONTRIBUTING.md](CONTRIBUTING.md).

Please report vulnerabilities privately, see [SECURITY.md](SECURITY.md).

## Author

Demo LLM is made by Raphael Kirchner.

- Built with AI agents. I show how in my workshops: [rphki.com](https://rphki.com)
- Consulting for software and AI projects: [customwebcode.com](https://customwebcode.com)

## License

- **Code:** [Apache-2.0](LICENSE)
- **Content:** the animations, explanations, examples and screenshots are licensed under
  [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) ([full text](LICENSE-CONTENT)). You may use and
  change them, also in your own courses, if you credit *Raphael Kirchner, Demo LLM* with a link to this repository
  and share your version under the same license.
- **Icon and photo:** all rights reserved. Forks must replace them.

[NOTICE](NOTICE) lists which files belong to what. The licenses of the libraries in the app are listed under
*About this app → open source software*.
