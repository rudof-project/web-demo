# Instructions for AI agents

These instructions are for all AI agents that work on the rudof web demo.
`README.md` tells how the demo works. Read it before you change a feature.

## The project

The demo is a static web page. It runs rudof in the browser, as WebAssembly
(the npm package `@rudof/rudof`). It uses Vite and JavaScript modules, with no
framework.

- `index.html` is the demo. `help.html` is the help page about manifests.
- `demo.js` connects the page to rudof. The other modules do one task each,
  and most of them have a unit test with the same name.
- `locales/` has the texts of the page, one JSON file for each language.
- `examples/inputs/<kind>/` has the examples of the inputs. Each file is one
  example. Do not write examples in the HTML or in the JavaScript.
- `tests/unit/` has the unit tests (Vitest, with jsdom).
- `tests/e2e/` has the browser tests (Playwright, with Chromium).

## Commands

You need Node.js 22 (22.12 or later) and npm.

```sh
npm ci              # install the dependencies
npm run dev         # serve the page at http://localhost:5173
npm run build       # build the page into dist/
npm test            # the unit tests
npm run test:e2e    # the browser tests, on the built page
```

The browser tests get rudof and the diagram libraries from `node_modules`.
They do not need the network.

## How to work

- Write the test first. Then change the code until the test passes.
- Before you finish, run `npm test` and `npm run test:e2e`. All the tests must
  pass.
- If a change removes or renames a value of a permalink, read the old value
  too. `VALUE_ALIASES` in `demo.js` maps old values to new values.
- To update rudof, change only `package.json` and `package-lock.json`. Use
  `npm install --save-dev --save-exact @rudof/rudof@<version>`.
- Update `README.md` when a feature changes.
- Do not add AI attribution to commits or pull requests.

## Texts and languages

The page is in English, Spanish, Japanese and Chinese (Simplified). The
browser language chooses the language. The language menu of the header (the icon with the letters 文A)
changes it. The browser keeps the choice.

### Where the texts are

- `locales/en.json` has the English texts. It is the reference.
- `locales/<code>.json` has the texts of another language. `<code>` is a
  language tag, such as `es` or `pt-BR`.
- `i18n.js` reads the files, chooses the language and writes the texts.
- The messages of rudof (errors, results) stay in English.

### Keys

- Group the keys by the part of the page: `header`, `data`, `validate`,
  `settings`, `demo` and so on.
- Give the key a name that tells the meaning, not the words.
- Do not use a key in two places that can have different words in other
  languages.

### HTML

- `data-i18n="key"` sets the text of the element.
- An element with `data-slot="name"` stays in its parent. The message puts
  it in place of `{name}`. Use slots for links, code and buttons inside a
  sentence.
- `data-i18n-attr="title:key;aria-label:key"` sets attributes. Use it also for
  `placeholder`, `data-label` and `data-viewer`.
- Keep the English text in the HTML too. A unit test makes sure that it is
  the text of `en.json`.

### JavaScript

- Use `t("key", { name: value })`. The message has `{name}` where the value
  goes.
- Use `tParts("key", { name: element })` for a message with elements in it.
- For numbers, use `count(n, "key")` of `text.js`, or a message with
  `key.one` and `key.other`. `t` chooses the form with `Intl.PluralRules` and
  `count`.
- Do not join parts of sentences. Write the whole sentence in one message,
  with placeholders. The word order changes in other languages.
- When the language changes, the page loads again. Thus constants can use
  `t`.

### Writing rules

- Write very short texts and simple sentences. They are easier to translate.
- At most 25 words in a sentence. A unit test checks it. In Japanese and
  Chinese, which have no spaces between words, the test counts at most 80
  characters in a sentence.
- Plain English, active voice and simple tenses.
- No contractions ("cannot", not "can't"), no em-dashes and no semicolons.
- No marketing words.
- Use one word for one meaning.

### Add a language

1. Copy `locales/en.json` to `locales/<code>.json`.
2. Set `meta.name` to the name of the language in that language, such as
   `Deutsch`.
3. Translate all the messages. Keep the keys and the placeholders.
   A language with one plural form, such as Japanese or Chinese, needs only
   the `.other` form of the plural messages. A language with more forms
   (`.few`, `.many`) can add them. `Intl.PluralRules` chooses the form.
4. If the language has no spaces between words, add it to `NO_SPACES` in
   `tests/unit/i18n.test.js`.
5. Run `npm test`. The tests check that each file has all the keys of
   English, and the same placeholders.

The language menu shows the new language with no other change. It shows each
language by its own name. Do not use flags: a flag is a country, not a
language.
