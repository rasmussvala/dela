#!/usr/bin/env node

/**
 * Writes the join page in every language: `join/index.html` in English and a
 * folder for each of the others, such as `join/pt-br/`. Run it after a change
 * to anything in this folder, and commit what it writes, since GitHub Pages
 * serves the files as they are:
 *
 *   node _join/generate.mjs
 *
 * The page is `page.html`, with `page.js` put into it. The words are in
 * `texts/<language>.json`, with notes for whoever translates them in
 * `notes.json`. To add a language, add its file, named by its code below.
 *
 * Every page carries the texts of all the languages, because it is shown in
 * the reader's language whatever the link says. That is less to download than
 * one screenshot, and the page never waits for a second file, or goes without.
 *
 * The name of this folder begins with _ so that GitHub Pages leaves it out.
 */

import { mkdir, readdir, readFile, writeFile } from "node:fs/promises"
import { resolve } from "node:path"
import process from "node:process"

/** The app's languages, from `src/i18n/languages.js` in opensplit-native. */
const CODES =
  "en sv nb da fi de nl fr es it pt-PT pt-BR pl cs hu tr uk id ja ko zh-Hant zh-Hans ru th sk el hr ro ms vi hi ca sl".split(
    " ",
  )

/** What the page has places for besides texts. */
const NOT_TEXTS = ["warning", "language", "site", "texts", "script"]

const PLACE = /\{\{(.*?)\}\}/g

const problems = []

const read = (path) => readFile(resolve(import.meta.dirname, path), "utf8")

async function readJson(path) {
  try {
    return JSON.parse(await read(path))
  } catch (error) {
    problems.push(`${path}: ${error.message}`)
    return {}
  }
}

const found = (pattern, source) =>
  [...source.matchAll(pattern)].map((match) => match[1])

const page = await read("page.html")
const script = await read("page.js")
const notes = await readJson("notes.json")

const files = await readdir(resolve(import.meta.dirname, "texts"))
for (const file of files) {
  if (!CODES.some((code) => file === `${code}.json`)) {
    problems.push(`texts/${file}: not one of the app's languages`)
  }
}

/** The texts of each language that has a file, in the app's order. */
const texts = {}
for (const code of CODES) {
  if (code === "en" || files.includes(`${code}.json`)) {
    texts[code] = await readJson(`texts/${code}.json`)
  }
}

// The texts the script can show, and so has to have in every language, and
// those that are only ever in the language of the link.
const shown = new Set([
  ...found(/data-(?:text|alt)="(.*?)"/g, page),
  ...found(/\btext\("(.*?)"\)/g, script),
])
const used = new Set([
  ...shown,
  ...found(PLACE, page).filter((place) => !NOT_TEXTS.includes(place)),
])

for (const name of used) {
  if (!(name in texts.en)) problems.push(`en: no text "${name}" for the page`)
}
for (const name of Object.keys(texts.en)) {
  if (!used.has(name)) problems.push(`en: "${name}" is not on the page`)
  if (!notes[name]) problems.push(`notes.json: no note on "${name}"`)
}
for (const name of Object.keys(notes)) {
  if (!(name in texts.en)) problems.push(`notes.json: no text "${name}"`)
}

const places = (text) => found(PLACE, text).sort().join(", ")

for (const [code, own] of Object.entries(texts)) {
  for (const [name, english] of Object.entries(texts.en)) {
    const text = own[name]
    if (typeof text !== "string" || !text.trim()) {
      problems.push(`${code}: "${name}" is missing`)
    } else if (places(text) !== places(english)) {
      problems.push(
        `${code}: "${name}" has the places [${places(text)}], not [${places(english)}]`,
      )
    }
  }
  for (const name of Object.keys(own)) {
    if (!(name in texts.en)) problems.push(`${code}: "${name}" is not in en`)
  }
}

if (problems.length > 0) {
  console.error(problems.join("\n"))
  console.error("No page was written.")
  process.exit(1)
}

const escaped = (text) =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;")

/** One language to a line, so that a diff shows which of them changed. */
const everyText = `{\n${Object.entries(texts)
  .map(([code, own]) => {
    const carried = Object.entries(own).filter(([name]) => shown.has(name))
    const json = JSON.stringify(Object.fromEntries(carried))
    // A "</script>" in a text would end the script.
    return `  "${code}": ${json.replace(/</g, "\\u003c")},\n`
  })
  .join("")}}`

for (const [code, own] of Object.entries(texts)) {
  const inFolder = code !== "en"
  const values = {
    ...Object.fromEntries(
      Object.entries(own).map(([name, text]) => [name, escaped(text)]),
    ),
    warning: "Written by _join/generate.mjs. Change the files there, not this.",
    language: code,
    site: inFolder ? "../../" : "../",
    texts: everyText,
    script: script.trim(),
  }
  const html = page
    .replace(/data-alt="(.*?)"/g, 'alt="{{$1}}" $&')
    .replace(/(data-text="(.*?)")>/g, "$1>{{$2}}")
    .replace(PLACE, (_, place) => values[place])

  // GitHub Pages tells capitals apart, so a folder's name has none.
  const folder = resolve(
    import.meta.dirname,
    "../join",
    inFolder ? code.toLowerCase() : "",
  )
  await mkdir(folder, { recursive: true })
  await writeFile(resolve(folder, "index.html"), html)
}

console.log(`Wrote the join page in ${Object.keys(texts).join(", ")}.`)
