# Security policy

Demo LLM runs entirely in the browser. It has no server, no accounts and no tracking. Security issues
are taken seriously, and responsible disclosure is appreciated.

## Supported versions

Only the current version is supported: the [published app](https://rphki.github.io/demo-llm/) and the
`main` branch.

## Reporting a vulnerability

**Please do not report security vulnerabilities through public GitHub issues.**

Report them privately through GitHub's private vulnerability reporting:

1. Go to the repository's **Security** tab.
2. Click **Report a vulnerability**, or [open the form directly](https://github.com/rphki/demo-llm/security/advisories/new).
3. Describe the issue, how to reproduce it and its possible impact. Name your system and browser.

What to expect:

- an acknowledgement within 7 days,
- an assessment and, if confirmed, a plan for a fix,
- credit in the fix, unless you prefer to stay anonymous.

Please allow reasonable time for a fix before disclosing the issue publicly.

## Scope

Relevant are, for example:

- questions, documents or files from the user's folder leaving the device, apart from the search words
  sent to Wikipedia while that switch is on,
- documents, folder contents, search results or model answers that run code in the page,
- weaknesses in the build or the deployment of the web app.

Not in scope:

- prompt injection, wrong answers and made-up facts from the model. Showing them is the purpose of the app,
- the example folder, which contains a harmless prompt injection on purpose.

## How the project handles security

- Dependencies are checked weekly with `npm audit`. Dependabot proposes updates.
- CodeQL scans the source code weekly and on every change to `main`.
- GitHub Actions are pinned to commit SHAs. The workflows use no secrets besides their own token.
