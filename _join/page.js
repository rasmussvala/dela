// The same rules as src/i18n/languageFor.ts in opensplit-native, so that the
// page and the app agree. In small letters, as some browsers write a region.
function codeFor(tag) {
  const [language, ...rest] = tag.toLowerCase().split("-")
  const script = rest.find((part) => /^[a-z]{4}$/.test(part))
  const region = rest.find((part) => /^([a-z]{2}|\d{3})$/.test(part))
  switch (language) {
    case "no":
    case "nn":
      return "nb"
    case "pt":
      return region === "br" ? "pt-br" : "pt-pt"
    case "zh":
      if (script) return `zh-${script}`
      return ["tw", "hk", "mo"].includes(region) ? "zh-hant" : "zh-hans"
    default:
      return language
  }
}

// The first of the reader's languages that Dela has, or English.
function readersLanguage() {
  for (const tag of navigator.languages ?? [navigator.language]) {
    const wanted = codeFor(tag)
    const found = Object.keys(TEXTS).find(
      (code) => code.toLowerCase() === wanted,
    )
    if (found) return found
  }
  return "en"
}

const language = readersLanguage()
const text = (name) => TEXTS[language][name]

// The page arrives in the language of the link, which is the sender's.
document.documentElement.lang = language
for (const part of document.querySelectorAll("[data-text]")) {
  part.textContent = text(part.dataset.text)
}
for (const image of document.querySelectorAll("[data-alt]")) {
  image.alt = text(image.dataset.alt)
}

// The invite code is in the part of the address after #, which browsers do not
// send to the server. Keep it that way: nothing on this page may send the code
// anywhere. The app makes these links in src/lib/inviteLink.ts in
// opensplit-native, and links already sent must keep working.
function readInviteCode() {
  try {
    return decodeURIComponent(location.hash.slice(1)).trim() || null
  } catch {
    // An encoded character was cut in half, so the code is not whole.
    return null
  }
}

// Touch counts as well as the name, because an iPad, and an Android phone
// asking for the desktop site, both say they are computers.
function isPhone() {
  return (
    /Android|iPhone|iPad|iPod/.test(navigator.userAgent) ||
    matchMedia("(pointer: coarse)").matches
  )
}

const element = (id) => document.getElementById(id)
let inviteCode = null

function show() {
  inviteCode = readInviteCode()
  const view = !inviteCode ? "incomplete" : isPhone() ? "steps" : "computer"
  for (const id of ["incomplete", "computer", "steps"]) {
    element(id).hidden = id !== view
  }
  element("copied").textContent = text("openFailed")
  element("copy").textContent = text("copy")
  element("copy").hidden = false
  if (inviteCode) {
    element("open").href =
      `opensplitnative://groups/${encodeURIComponent(inviteCode)}`
  } else {
    element("open").removeAttribute("href")
  }
}

// For the browsers inside chat apps, which may not offer the clipboard.
function copyBySelecting(code) {
  const field = document.createElement("textarea")
  field.value = code
  field.readOnly = true
  field.style.position = "fixed"
  field.style.opacity = "0"
  document.body.append(field)
  field.select()
  field.setSelectionRange(0, code.length)
  let copied = false
  try {
    copied = document.execCommand("copy")
  } catch {
    // Not allowed here either.
  }
  field.remove()
  element("copy").focus()
  return copied
}

async function copy() {
  const code = inviteCode
  const status = element("copied")
  // Emptied first, so that a screen reader says it again the next time.
  status.textContent = ""
  let copied = true
  try {
    await navigator.clipboard.writeText(code)
  } catch {
    copied = copyBySelecting(code)
  }
  if (copied) {
    status.textContent = text("copied")
    element("copy").textContent = text("copyAgain")
  } else {
    const codeText = document.createElement("span")
    codeText.className = "code"
    codeText.textContent = code
    const [before, after] = text("copyByHand").split("{{code}}")
    status.replaceChildren(before, codeText, after)
    element("copy").hidden = true
  }
}

element("copy").addEventListener("click", copy)
addEventListener("hashchange", show)
show()
