# Fonts (interface)

The prototype's three families, self-hosted. Pages import `src/fonts/fonts.css`
and use these family names, always with a fallback:

| Family    | Use                         | Weights kept |
|-----------|-----------------------------|--------------|
| `Michroma`| Headings (party and /clean) | 400          |
| `Saira`   | Body text, buttons          | 400, 600 (width 112%) |
| `Doto`    | The stereo bar display      | 900          |

Files live in `public/fonts/` and are built by `scripts/fonts/subset.sh` from
the Google Fonts sources (SIL Open Font License; licences ship beside the files).
