# michaelrrawson.github.io

Michael Rawson's personal site. Plain files, no build step; GitHub Pages serves them.
The adventure map lives in its own repo (`log`) and shows up at `/log/`.

## Sections and where their content lives

| Section  | Source |
|----------|--------|
| Journal  | `posts/index.json` (list) + one Markdown file per post in `posts/` |
| Trips    | The log's trips (Supabase). Optional long write-ups: `trips/index.json` + Markdown in `trips/` |
| Log      | The log's entries (Supabase), with `/log/data/entries.json` as backup |
| Photos   | Every photo on a log entry, plus `photos/index.json` for standalone photos (files in `photos/`) |
| Music    | `data/music/` — copied from the Musicboard sync (reviews, /10 rankings, genres, cover sprite) |
| Writing  | `writing/index.json` + one HTML fragment per essay (images in `writing/img/`) |

## Adding a journal post

1. Write `posts/2026-12-20-my-post.md` (Markdown). Images go in `posts/img/` and are written `![caption](img/file.jpg "caption")`.
   Videos (kendama edits, etc.): a line on its own like `{{video https://youtu.be/XXXX}}` (YouTube, Vimeo or an .mp4 URL).
2. Add it to the top of `posts/index.json`:
   ```json
   {"slug":"my-post","file":"2026-12-20-my-post.md","title":"My post","date":"2026-12-20","summary":"One line.","tags":["kendama"]}
   ```
   `"draft": true` hides a post.

## Trip write-ups

`trips/index.json` maps a log trip id to a write-up file, e.g. `{"wind-rivers-2026": {"file": "wind-rivers.md", "cover": "img/cirque.jpg"}}`.
A new id that isn't in the log creates a standalone trip (give it `title`, `start`, `end`).
Without a write-up, a trip shows the notes typed into the log.

## Standalone photos

Put files in `photos/` and list them in `photos/index.json`:
`{"src":"2026-12-film-01.jpg","cap":"Caption","place":"Provo, Utah","date":"2026-12-14"}`
