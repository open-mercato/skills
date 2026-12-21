#!/usr/bin/env node
// Is <login> on the allow-list in <file>? Exit 0 = allowed, 1 = not on the list,
// 2 = the list could not be parsed (treat as "not checked", never as allowed).
// JSON file: an array of logins, or an object with a `logins` or `members` array.
// Any other file: the array literal assigned to the identifier <name>
// (`<name> = [...]`, `<name>: Set<string> = new Set([...])`); only string literals
// inside that one array count — comments, other lists and fixtures never do.
// Usage: allowed-cutters.mjs <file> <name> <login>   (file content on stdin when <file> is "-")
import { readFileSync } from 'node:fs'

const [file, name, login] = process.argv.slice(2)
const stop = (code, message) => { process.stderr.write(message + '\n'); process.exit(code) }
if (!file || !name || !login) stop(2, 'usage: allowed-cutters.mjs <file> <name> <login>')
if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name)) stop(2, 'name must be an identifier')
if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(login)) stop(2, 'login is not a valid login')

let text
try { text = readFileSync(file === '-' ? 0 : file, 'utf8') } catch (error) { stop(2, `cannot read ${file}: ${error.message}`) }

const stripComments = source => {
  let out = ''
  let quote = null
  for (let index = 0; index < source.length; index++) {
    const char = source[index]
    if (quote) {
      out += char
      if (char === '\\') { out += source[++index] ?? ''; continue }
      if (char === quote) quote = null
      continue
    }
    if (char === '"' || char === "'" || char === '`') { quote = char; out += char; continue }
    if (char === '/' && source[index + 1] === '/') { while (index < source.length && source[index] !== '\n') index++; out += '\n'; continue }
    if (char === '/' && source[index + 1] === '*') { const end = source.indexOf('*/', index + 2); index = end === -1 ? source.length : end + 1; out += ' '; continue }
    out += char
  }
  return out
}

let logins = null
if (/\.json$/i.test(file)) {
  try {
    const data = JSON.parse(text)
    logins = Array.isArray(data) ? data : Array.isArray(data?.logins) ? data.logins : Array.isArray(data?.members) ? data.members : null
  } catch { logins = null }
} else {
  const source = stripComments(text)
  const declaration = new RegExp(`(?:^|[^A-Za-z0-9_$.])${name.replace(/\$/g, '\\$')}\\s*(?::[^=\\n]*)?=`, 'm').exec(source)
  if (declaration) {
    const open = source.indexOf('[', declaration.index + declaration[0].length)
    const statementEnd = source.slice(declaration.index + declaration[0].length).search(/;|\n\s*\n/)
    const limit = statementEnd === -1 ? source.length : declaration.index + declaration[0].length + statementEnd
    if (open !== -1 && open < limit) {
      let depth = 0
      let close = -1
      let quote = null
      for (let index = open; index < source.length; index++) {
        const char = source[index]
        if (quote) { if (char === '\\') index++; else if (char === quote) quote = null; continue }
        if (char === '"' || char === "'" || char === '`') { quote = char; continue }
        if (char === '[') depth++
        if (char === ']' && --depth === 0) { close = index; break }
      }
      if (close !== -1) logins = [...source.slice(open + 1, close).matchAll(/(["'`])((?:\\.|(?!\1).)*)\1/g)].map(match => match[2])
    }
  }
}

if (!Array.isArray(logins) || logins.length === 0 || logins.some(entry => typeof entry !== 'string')) stop(2, `no ${name} allow-list found in ${file}`)
const wanted = login.toLowerCase()
if (logins.some(entry => entry.toLowerCase() === wanted)) { process.stdout.write(`allowed: ${login} is on ${name} (${logins.length} logins)\n`); process.exit(0) }
stop(1, `not allowed: ${login} is not on ${name} in ${file} (${logins.length} logins)`)
