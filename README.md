# Pathify

Pathify is a university study workspace built for the [2026 Shanghai Impact Hackathon](https://luma.com/nx0iceok), organized by [The Impact Room](https://www.theimpactroom.co/) and presented by The Arch. It turns lecture PDFs into a study roadmap, lessons linked to source pages, and quizzes with feedback.

**Try the built-in sample first.** Data Structures & Algorithms (CS301) includes five prewritten chapters, lecture PDFs, worked examples, and quizzes. It runs without an account, Canvas token, or AI API key.

**Use your own course material.** Upload a lecture PDF or connect an authorized SJTU Canvas account to import one. Generating new study materials requires a supported AI provider and your own API key.

![Pathify’s My Semester dashboard showing the built-in sample course and optional SJTU Canvas setup](docs/screenshots/my-semester.png)

## Start locally

Install Node.js **22.13 or newer** and npm. Clone or download this repository and run the following commands from the folder containing `package.json`.

```sh
npm ci
npm run dev
```

Open [http://127.0.0.1:5173/](http://127.0.0.1:5173/) and select **Try the sample course**. Vite serves the React app and the Express API on the same local origin.

<details>
<summary>Run the production build locally</summary>

```sh
npm run build
npm start
```

Open [http://127.0.0.1:4173/](http://127.0.0.1:4173/). Set the server’s `PORT` environment variable to change the production port.

</details>

## Try the sample course

1. On **My Semester**, select **Try the sample course** and open **Binary Search**.
2. Choose **Teach me from the beginning → 5 minutes → Worked example**, start the session, and step through the array trace. Study sessions also offer 10- and 20-minute options, a quick summary, and a step-by-step explanation.
3. Select **Finish lesson & check understanding**, submit the quiz, and review the score and answer explanations.
4. Open **My Progress** and refresh to see the saved attempt.

Pathify tracks chapter views, finished lessons, and quiz attempts. A chapter counts as assessed after a passing score. Study preferences and quiz history are saved in your browser for the local URL you use.

<details>
<summary>See the sample chapter and progress screens</summary>

**Binary Search chapter**

![The Binary Search chapter with learning objectives, lecture notes, and study and assessment options](docs/screenshots/binary-search.png)

**My Progress after a sample quiz**

![My Progress showing one of five sample chapters assessed and a saved Binary Search quiz result](docs/screenshots/my-progress.png)

</details>

## Study from an uploaded PDF

1. On **My Semester** or a course page, select **Upload Course Material**, choose or name a course, and upload a PDF with selectable text.
2. Pathify extracts and saves the text locally. On the course page, select **Open PDF** to view the original document.
3. To generate new study materials, [configure a live AI provider](#optional-live-ai), confirm that the extracted text can be shared with that provider, and select **Generate AI roadmap**.

Generated topics include learning objectives, references to source pages, and lesson formats. Quizzes show answer explanations and exclude questions flagged as unclear or unsupported. A quiz is available when at least three questions pass review.

Uploads are limited to **10 MB, 100 pages, and 60,000 extracted characters**. Image-only scans need OCR before upload. Pathify keeps the original PDFs, extracted text, generated study materials, and page references in the local `.coursepath-data/` folder.

## Optional SJTU Canvas integration

Sign in to [SJTU Canvas](https://oc.sjtu.edu.cn/) to access your enrolled courses and manage your personal access token.

If you have an authorized SJTU Canvas account, copy [`.env.example`](.env.example) to `.env` in the project root if the file doesn’t already exist. Set the following values and restart the dev server.

| Variable | Value |
| --- | --- |
| `CANVAS_BASE_URL` | `https://oc.sjtu.edu.cn` |
| `CANVAS_API_TOKEN` | Your own SJTU Canvas personal access token |

On **My Semester → SJTU Canvas courses**, open an enrolled course and select **Browse Canvas materials**. Choose a lecture PDF to import, then use **Open PDF** to view it. Older imports may offer **Reimport original PDF** if the original file was never saved.

Pathify saves the selected PDF and its extracted text locally. Canvas page titles may appear for reference. To generate a roadmap from an imported Canvas PDF, confirm external processing and select **Generate Learning Path**.

Canvas credentials stay on the server, and the bearer token is sent only to the trusted SJTU Canvas origin. The importer supports signed HTTPS redirects to the university’s JCloud storage endpoint. The optional `CANVAS_FILE_ORIGINS` setting accepts a comma-separated list of exact HTTPS origins for other verified storage services.

## Optional live AI

Copy [`.env.example`](.env.example) to `.env` in the project root if the file doesn’t already exist. Keep your credentials in that server-side file and restart `npm run dev` after saving it.

| Variable | OpenDev Credits setting |
| --- | --- |
| `AI_API_KEY` | Your own gateway API key |
| `AI_BASE_URL` | `https://api.openai-next.com/v1` |
| `AI_MODEL` | A model enabled in your Credits account that supports Chat Completions and JSON mode |

For gateway setup and API examples, see the [OpenDev Credits quickstart](https://credits.openai-next.com/guide/quickstart).

Pathify also supports the official OpenAI endpoint at `https://api.openai.com/v1`, with `gpt-4.1-mini` as the app’s default model for that endpoint.

### Focus Assist

In a lesson, open **I’m Stuck** to choose a suggested prompt or ask your own question. Conversational Focus Assist is in testing and uses the same AI provider configuration as AI roadmap generation. The app explains what is shared when you send a message. Sharing an uploaded lesson’s summary and objectives requires separate consent.

### Test the live connection

With the dev server running, check whether the backend loaded an AI configuration.

```sh
curl -sS http://127.0.0.1:5173/api/assistant/status
```

A response of `{"configured":true}` means the backend loaded a configuration. To test an actual provider reply, send a sample question from the bundled Binary Search lesson.

```sh
curl --fail-with-body -sS http://127.0.0.1:5173/api/assistant/chat \
  -H 'Content-Type: application/json' \
  --data '{
    "courseId": "CS301",
    "chapterId": "binary-search",
    "prompt": {
      "kind": "question",
      "text": "Why does binary search need a sorted array?"
    }
  }'
```

A successful response includes `answer`, `basis`, and `sharedLessonContext`. A `503` means live AI is unavailable because the app has no valid provider configuration. A `502` means the provider request or response validation failed. The built-in sample lessons and quizzes remain available in either case.

## CS301 lecture PDFs

Use **Open lecture PDF** or **Download PDF** from a sample chapter. The PDFs, web lessons, and quiz feedback use the bundled content in [src/data/catalog.json](src/data/catalog.json).

After editing the catalog, you can regenerate the PDFs in an environment with Python and ReportLab installed.

```sh
python3 scripts/generate-lecture-pdfs.py
```

Pass a chapter ID such as `binary-search` to regenerate just that PDF. The app serves the bundled files from `public/materials/cs301/` without a Python runtime.

## Built with

React, TypeScript, Vite, Express, and PDF.js.

Pathify is a single-user, local-development prototype. A shared deployment would require authentication, per-user data storage, and institution-approved Canvas authorization.
