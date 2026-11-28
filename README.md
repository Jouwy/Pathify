# Pathify

Your courses. Your pace. Your learning path.

Pathify is a university study workspace built for the Shanghai Impact Hackathon. It turns uploaded lecture PDFs into course roadmaps, tailored study sessions, focused help, and scored assessments.

**Try the built-in sample first.** Data Structures & Algorithms (CS301) is a static, prewritten sample with five chapters, lecture PDFs, worked examples, and quizzes. It runs without an account or API key. The app saves your quiz attempts in the browser.

**Use your own course material.** Upload a local PDF or connect your authorized SJTU Canvas account to import a lecture PDF. Generating a new roadmap, lessons, and quizzes requires your own supported AI provider configuration.

## Start locally

Use Node.js 22.13 or later and npm. From the project folder, run:

```sh
npm ci
npm run dev
```

Open [http://127.0.0.1:5173/](http://127.0.0.1:5173/) in a browser. Vite serves React and mounts the Express assistant API on the same local origin. No account or environment file is needed for the sample-material experience.

To serve the production build locally:

```sh
npm run build
npm start
```

Open [http://127.0.0.1:4173/](http://127.0.0.1:4173/). Set the server's `PORT` environment variable to change this port. Run these commands from the project root.

## Try the main journey

On **My Semester**, select **Try the sample course**. Open **Binary Search → Teach me from the beginning**. Select **5 minutes → Worked example**, start the session, and step through the array trace. Finish the lesson and submit the quiz to get a score and feedback. Open **My Progress** and refresh to see the saved attempt.

A chapter counts toward course progress after a passing assessment. Opening a chapter records a view. Finishing a lesson records study activity. The pass threshold is defined in [src/data/progress.ts](src/data/progress.ts). Progress, preferences, and quiz results are stored per browser and origin.

## Study from an uploaded PDF

On **My Semester** or a course page, choose **Upload Course Material**, select or name a course, and upload a PDF with selectable text. The server extracts text locally. Review the extracted pages on the course page, then confirm that the text may be shared with the configured external AI provider and select **Generate AI roadmap**. Live Focus Assist asks for confirmation for each request.

Each generated topic has learning objectives, source pages, lesson formats, and a reviewed quiz. Questions with an unclear or unsupported answer are flagged and excluded from scoring. A quiz is available when at least three questions pass review.

Uploads are limited to 10 MB, 100 pages, and 60,000 extracted characters. Image-only scans need a separate OCR step before upload. Uploaded metadata and text, generated study materials, and page references are kept in the local `.coursepath-data/` directory. The original PDF is stored locally for the document viewer. Quiz attempts and study preferences use the existing browser progress storage. The app is designed for single-user local development.

## Read and import PDFs from SJTU Canvas

Set `CANVAS_BASE_URL=https://oc.sjtu.edu.cn` and your own `CANVAS_API_TOKEN` in the server-side `.env`, then restart the dev server. **My Semester → SJTU Canvas courses** shows your enrollments. Open a course, choose **Browse Canvas materials**, and select the lecture PDF to import. To read the original pages, choose **Open PDF**. Older imports offer **Reimport original PDF** when the original file was never saved. To generate a learning path, confirm external processing on the course page.

Pathify imports each selected Canvas file once and keeps the original and its extracted text locally. It lists Canvas page titles for reference and uses only the selected PDF for learning content. Canvas download URLs and credentials stay on the server. Pathify accepts signed redirects from the selected Canvas file to the university’s documented JCloud S3 endpoint. For other verified file storage services, the optional `CANVAS_FILE_ORIGINS` server setting accepts a comma-separated list of exact HTTPS origins. Each file download uses a DNS address checked for public routing, and Canvas authentication headers are confined to the Canvas origin.

This integration is for one local user. A multi-user deployment requires institution-approved Canvas OAuth and per-user authorization and storage.

## CS301 lecture PDFs

Use **Open lecture PDF** or **Download PDF** on any chapter in the CS301 roadmap. Each PDF contains a worked example, a step-by-step method, and a practice exercise with a solution. The PDFs, web lessons, and source-linked quiz feedback use the chapter content in [src/data/catalog.json](src/data/catalog.json).

After changing CS301 content, regenerate the bundled PDFs with `python3 scripts/generate-lecture-pdfs.py` in an environment with ReportLab installed. Pass a chapter ID such as `binary-search` to regenerate one PDF. The app serves the generated files from `public/materials/cs301/` without a Python runtime.

## Optional live AI

For the hackathon gateway, use a server-side `.env` in the project root. Start from `.env.example` if the file is missing.

| Variable | OpenDev Credits setting |
|---|---|
| `AI_API_KEY` | Your gateway key |
| `AI_BASE_URL` | `https://api.openai-next.com/v1` |
| `AI_MODEL` | An enabled model ID from your Credits account that supports Chat Completions and JSON mode |

The backend also supports the official OpenAI endpoint at `https://api.openai.com/v1`, with `gpt-4.1-mini` as its default model. The assistant sends the learner’s question and the selected chapter’s demo notes to the configured provider and renders the reply as plain text. PDF generation and PDF-based Focus Assist use the same backend configuration. [OpenDev Credits quickstart](https://credits.openai-next.com/guide/quickstart)

### Test the live connection

Restart `npm run dev` after saving `.env`. In a lesson, open **I’m Stuck → Live AI guidance**, ask “Why can I discard the left half after comparing 23 with 16?” in Binary Search, and click **Ask with course notes**. You can also send a sample question through the same backend route from a terminal:

```sh
curl --fail-with-body -sS http://127.0.0.1:5173/api/assistant \
  -H 'Content-Type: application/json' \
  --data '{"courseId":"CS301","chapterId":"binary-search","question":"Why can I discard the left half after comparing 23 with 16?"}'
```

A successful request returns `answer` and `sources` JSON. A `503` means live guidance is disabled. A `502` means the upstream request or response validation failed. Demo guidance and quizzes remain available in either case. Keep `.env` local and use `.env.example` for shared setup instructions.

See [DEMO.md](DEMO.md) for the 60-second run of show, [BUILD_NOTES.md](BUILD_NOTES.md) for implementation and limitations, and [PITCH_OUTLINE.md](PITCH_OUTLINE.md) for the three-slide pitch.
