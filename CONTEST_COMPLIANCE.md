# ZEN Study Programming Contest 2026 Summer compliance memo

Checked against the Web application division page and formal rules on
2026-08-26.

## Submission status

- Category: Web application division
- Runtime: HTML, CSS, JavaScript, and browser-standard APIs
- External JavaScript runtime libraries: none
- Desktop and mobile Chrome: supported
- Live URL: https://local-quiz-studio.pages.dev/
- Source repository: https://github.com/hinahina-vr/local-quiz-studio-contest
- Repository visibility: public
- Required repository-root thumbnail: `contest-thumbnail.png` (actual app capture)

## Runtime replacement inventory

| Previous dependency | Current implementation |
| --- | --- |
| React / React DOM | `src/native-ui/` DOM renderer and hooks |
| Dexie | `src/native-db.ts` IndexedDB wrapper |
| Papa Parse | CSV parser and serializer in `src/features/csv-import/csv.ts` |
| Zod | Schema validation in `src/native-validation.ts` |
| Lucide | Repository-owned SVG icon renderer in `public/native-runtime.js` |
| marked / DOMPurify | Safe Markdown parser and sanitizer in `public/native-runtime.js` |
| KaTeX | Lightweight math notation renderer and `public/native-math.css` |
| Three.js | Canvas 2D theme atmosphere in `public/native-stage.js` |

Three.js was not globally unused: it previously ran only for the desktop
`fantasy` theme when motion was enabled. Because that was a narrow enhancement,
it was replaced with Canvas 2D while preserving the existing CSS theme and
page structure. Other listed packages were actively used and therefore had to
be replaced rather than merely removed.

## Dependency audit result

The audit covers the package manifest and lockfile, application imports, both
HTML entry points, dynamic script loading, the Cloudflare build output, and
Chrome's actual network log.

- `package.json` has no entries in `dependencies`.
- Every `src/` import is relative or targets the repository-owned `native-ui`
  alias.
- `index.html` and `studio.html` load no CDN resource and no `vendor/` path.
- `dist/` contains no `vendor/` directory and no former-library import.
- Fresh desktop and mobile Chrome loads requested only same-origin runtime,
  style, font, image, and data files. `THREE`, `React`, and `Dexie` globals were
  absent.
- `react-is` in `package-lock.json` is a development-only transitive dependency
  of Testing Library's formatter. Sharp platform packages are development-only
  optional dependencies of Wrangler/Miniflare. Neither is bundled or loaded by
  the application.
- Every direct `devDependency` is used for build/type checking, automated
  tests, or Cloudflare deployment; none is a browser runtime dependency.

`tests/contest-dependencies.test.ts` enforces the runtime boundary so an npm
runtime dependency, CDN asset, non-local source import, or former-library stage
implementation cannot be added unnoticed.

## Optional Windows portable package

The GitHub release may additionally provide `Quiz-ZEN-Academy-Windows.zip` for
users who do not work with Node.js or a terminal. Its small launcher is built
from `portable/windows/QuizZenLauncher.cs` using Windows' .NET Framework system
libraries. It binds only to the loopback address at `127.0.0.1:57421`, serves
the same generated browser files, and does not add a cloud database or an
externally reachable listener. The launcher is optional packaging and does not
change the submitted browser runtime or its JavaScript dependency boundary.

## UI preservation guard

`tests/original-ui-contract.test.ts` verifies that the approved quiz CSS is
byte-for-byte identical after removing only the three local `@font-face`
declarations. It also normalizes the runtime-loading substitutions and checks
the original HTML and application runtime hashes. Existing theme, LLM, source,
right-rail, save/load, and maintenance controls remain contractual.

## Content and attribution

- Original sample questions are covered by `LICENSE-CONTENT` (CC0 1.0).
- IPA past questions remain IPA copyrighted material, are not CC0, and display
  source, question metadata, modification notice, and current IPA conditions
  from each question's “出典はこちら” link.
- The Kaisei Opti font is locally hosted under SIL Open Font License 1.1.
- Theme raster images were created specifically for this project.

## Final checks before entry

1. Run `npm run typecheck`, `npm test`, and `npm run build:cloudflare`.
2. Test quiz and studio flows on desktop and mobile Chrome without console or
   network errors.
3. Verify that no external script or font CDN request occurs.
4. Confirm that `contest-thumbnail.png` still represents the submitted build.
5. Commit, push, deploy the same commit, then change the GitHub repository to
   public before submitting its URL.

Official references:

- https://progedu.github.io/webappcontest/2026/summer/index.html
- https://www.nnn.ed.nico/rules/programming_course_contest
