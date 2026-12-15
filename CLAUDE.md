# Engineering Blog

A VitePress-based engineering blog. Published content lives in `docs/`; raw notes awaiting curation live in `notes-inbox/` and are not published.

## Commands

```bash
pnpm docs:dev
pnpm docs:build
pnpm docs:preview
```

## Content principles

- Keep the blog focused on software engineering, backend development, infrastructure, data engineering, AI engineering, and system architecture.
- Publish reusable technical explanations and real engineering problem/solution write-ups; do not publish daily diaries or unrelated life content.
- Preserve factual details from the original engineering experience. Distinguish verified results from hypotheses and items that still need validation.
- Use one primary category per article and add tags for cross-cutting topics.
- Keep raw or incomplete notes in `notes-inbox/` until they have been reviewed and rewritten as standalone articles.

## Structure

- `docs/backend/`: Go and Python backend notes; Java can be added when content exists.
- `docs/devops/`: Docker, Linux, Nginx, shell, deployment and operations.
- `docs/engineering/`: Git, tooling and software delivery practices.
- `docs/data-engineering/`: Spark, Redis, databases and scheduling.
- `docs/ai-engineering/`: LLM, Agent, RAG, protocols and model serving.
- `docs/architecture/`: authentication, messaging and distributed systems.
- `notes-inbox/`: unpublished source notes for future curation.
