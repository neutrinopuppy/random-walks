// Locks pages behind a password. Quarto runs this after every build (_quarto.yml, post-render).
//
// This repository is public, so a locked page's text is never kept in it. A locked page is three things:
//
//   essays/risk-model.qmd               in the repository: only the top block (title, description, date and
//                                       `protected: true`). No text.
//   _private/essays/risk-model.md       NOT in the repository (.gitignore): the text. Its figures script sits
//   _private/essays/risk-model/         next to it, the same way a chapter's folder does.
//   locked/essays/risk-model.json       in the repository: the whole finished page, encrypted.
//
// On a computer that has the text and the password, a build reads the text into the page (tools/private.lua),
// makes the real page, encrypts it, and saves it as the .json (only when the page actually changed).
// Commit that file to publish the new version.
// On a computer without the text (GitHub, which builds the site on every push), the page comes out empty, and
// this script puts the encrypted copy from the .json into it. GitHub never needs the password.
//
// Either way the published page shows the nav bar, header image and title, then a password box. The text is
// not in the file, in the site search, or anywhere else on the site until the right password is typed.
//
// The password comes from, in this order:
//   1. the environment variable WEBTEXT_PAGE_PASSWORD
//   2. a one-line file called .page-password in the project folder (listed in .gitignore)
// If the text is here but the password is not, the build stops with an error and the page is written out
// locked and empty, so it can never be published readable by accident.
//
// To lock another page: add `protected: true` to its top block and move everything below the top block into
// _private/<same folder>/<same name>.md. Scripts in the page's own folder move to _private too; pictures
// there would stay public.
//
// What this does NOT hide: the page's title, description, date and header image.
//
// No libraries: this uses the encryption built into Deno (which Quarto brings with it) and into every browser.

const ROOT = new URL("..", import.meta.url).pathname.replace(/\/$/, "");
const outEnv = Deno.env.get("QUARTO_PROJECT_OUTPUT_DIR") || "_site";
const OUT = outEnv.startsWith("/") ? outEnv : `${ROOT}/${outEnv}`;
const PRIVATE = `${ROOT}/_private`, LOCKED = `${ROOT}/locked`;
const ROUNDS = 600000;                 // how many times the password is stirred: slows down guessing
const MARK = "<!-- wt-locked -->";

const LOCK_SVG = '<svg class="wt-lockicon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><rect x="3" y="7" width="10" height="7.5" rx="1.6" fill="currentColor"/><path d="M5.2 7V5a2.8 2.8 0 0 1 5.6 0v2" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';

type Sealed = { s: string; i: string; n: number; c: string };

function b64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function unb64(s: string): Uint8Array {
  const b = atob(s), a = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
  return a;
}
async function exists(path: string): Promise<boolean> {
  try { await Deno.stat(path); return true; } catch { return false; }
}
async function readIfThere(path: string): Promise<string> {
  try { return await Deno.readTextFile(path); } catch { return ""; }
}

// every .qmd in the project whose top block says protected: true, as paths like "essays/risk-model"
async function protectedPages(dir = ROOT, rel = ""): Promise<string[]> {
  const found: string[] = [];
  for await (const entry of Deno.readDir(dir)) {
    if (entry.name.startsWith(".") || entry.name.startsWith("_")) continue;
    const path = `${dir}/${entry.name}`, relPath = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory) found.push(...await protectedPages(path, relPath));
    else if (entry.name.endsWith(".qmd")) {
      const front = (await Deno.readTextFile(path)).match(/^---\r?\n([\s\S]*?)\r?\n---/);
      if (front && /^protected:\s*true\b/m.test(front[1])) found.push(relPath.replace(/\.qmd$/, ""));
    }
  }
  return found;
}

async function password(): Promise<string> {
  const fromEnv = (Deno.env.get("WEBTEXT_PAGE_PASSWORD") || "").trim();
  return fromEnv || (await readIfThere(`${ROOT}/.page-password`)).trim();
}

async function key(pass: string, salt: Uint8Array, rounds: number, use: KeyUsage): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: rounds, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, [use]);
}
// `salt` is reused from the last copy when the password has not changed, so a tab that is already unlocked
// stays unlocked when the page is rebuilt (which is what makes writing with the live preview bearable).
async function encrypt(plain: string, pass: string, salt = crypto.getRandomValues(new Uint8Array(16))): Promise<Sealed> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(pass, salt, ROUNDS, "encrypt"), new TextEncoder().encode(plain));
  return { s: b64(salt), i: b64(iv), n: ROUNDS, c: b64(new Uint8Array(sealed)) };
}
async function decrypt(box: Sealed, pass: string): Promise<string | null> {
  try {
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(box.i) }, await key(pass, unb64(box.s), box.n, "decrypt"), unb64(box.c));
    return new TextDecoder().decode(plain);
  } catch { return null; }
}

// The script that runs on the locked page. It is plain JavaScript for the browser, kept as text here.
const UNLOCK_JS = `(function () {
  var box = document.getElementById("wt-lock"), data = document.getElementById("wt-lock-data");
  if (!box || !data) return;
  var d = JSON.parse(data.textContent), form = document.getElementById("wt-lock-form"), input = document.getElementById("wt-lock-pw"),
      err = document.getElementById("wt-lock-err"), KEY = "wt-lock:" + location.pathname;
  function bytes(s) { var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  function text(a) { var s = ""; for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s); }
  function say(words) { err.textContent = words; err.hidden = false; }
  if (!window.crypto || !crypto.subtle) { say("This page can only be unlocked over https."); return; }
  function stir(pw) {
    return crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveBits"]).then(function (base) {
      return crypto.subtle.deriveBits({ name: "PBKDF2", salt: bytes(d.s), iterations: d.n, hash: "SHA-256" }, base, 256);
    }).then(function (bits) { return new Uint8Array(bits); });
  }
  function open(bits) {
    return crypto.subtle.importKey("raw", bits, "AES-GCM", false, ["decrypt"]).then(function (key) {
      return crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes(d.i) }, key, bytes(d.c));
    }).then(function (plain) { return new TextDecoder().decode(plain); });
  }
  // The real page may have been built before the site's style files last changed, and their names carry a
  // code that changes with them. Point it at the copies this build of the site has.
  function freshen(html) {
    var now = {}, plain = function (u) { return u.replace(/-[0-9a-f]{20,}/g, ""); };
    (d.a || []).forEach(function (u) { now[plain(u)] = u; });
    return html.replace(/(href|src)="([^"]*site_libs\\/[^"]*)"/g, function (all, attr, u) { var k = plain(u); return now[k] && now[k] !== u ? attr + '="' + now[k] + '"' : all; });
  }
  // A reload of an unlocked page would otherwise land back at the top. This goes into the real page: it notes
  // how far down the reader is when the page is left, and returns there (once the page has grown long enough)
  // when it is opened again in this tab.
  var KEEP = "<script>(function(){var k='wt-lock-y:'+location.pathname;try{var y=+sessionStorage.getItem(k);if(y&&!location.hash){var n=0,t=setInterval(function(){if(document.documentElement.scrollHeight>=y+innerHeight||++n>40){clearInterval(t);scrollTo({top:y,left:0,behavior:'instant'});}},75);}}catch(e){}addEventListener('pagehide',function(){try{sessionStorage.setItem(k,String(Math.round(scrollY)));}catch(e){}});})();<\\/script>";
  function show(html) {                       // swap the whole page for the real one, once this one has finished loading
    html = freshen(html).replace("</body>", KEEP + "</body>");
    function swap() { document.open(); document.write(html); document.close(); }
    if (document.readyState === "complete") swap(); else window.addEventListener("load", swap);
  }
  function remember(bits) { try { sessionStorage.setItem(KEY, text(bits)); } catch (e) {} }
  function forget() { try { sessionStorage.removeItem(KEY); } catch (e) {} }
  // already unlocked in this tab: open straight away (forgotten when the tab closes)
  var saved = null;
  try { saved = sessionStorage.getItem(KEY); } catch (e) {}
  if (saved) open(bytes(saved)).then(show, forget);
  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    err.hidden = true;
    var button = form.querySelector("button");
    button.disabled = true;
    stir(input.value).then(function (bits) { return open(bits).then(function (html) { remember(bits); show(html); }); })
      .catch(function () { button.disabled = false; say("That password didn’t work."); input.select(); });
  });
  input.focus();
})();`;

function gate(payload: Sealed | null, assets: string[], why = ""): string {
  const inside = payload
    ? `<p>${LOCK_SVG} This page is locked. Enter the password to read it.</p>
<form id="wt-lock-form"><label class="visually-hidden" for="wt-lock-pw">Password</label><input id="wt-lock-pw" type="password" autocomplete="off" placeholder="Password" required><button type="submit" class="wt-btn is-primary">Unlock</button></form>
<p class="wt-lock-err" id="wt-lock-err" role="alert" hidden></p>
<script type="application/json" id="wt-lock-data">${JSON.stringify({ ...payload, a: assets })}</script>
<script>${UNLOCK_JS}</script>`
    : `<p>${LOCK_SVG} This page is locked, and ${why}, so there is nothing here to unlock.</p>`;
  return `\n${MARK}\n<div class="wt-lock" id="wt-lock">\n${inside}\n</div>\n`;
}

async function lock(page: string, pass: string): Promise<boolean> {
  // A copy of the page's scripts left in the site folder by a build from before the page was locked would
  // still be readable there. Clear any out.
  const mine = `${PRIVATE}/${page}`, theirs = `${OUT}/${page}`;
  if (await exists(mine) && await exists(theirs)) {
    for await (const f of Deno.readDir(mine)) {
      if (f.isFile && await exists(`${theirs}/${f.name}`)) {
        await Deno.remove(`${theirs}/${f.name}`);
        console.log(`lock: removed a leftover readable copy of ${page}/${f.name} from the built site`);
      }
    }
  }

  const file = `${OUT}/${page}.html`;
  if (!await exists(file)) return true;                       // not built this time
  let html = await Deno.readTextFile(file);
  if (html.includes(MARK)) return true;                        // already locked by an earlier run
  const dir = page.includes("/") ? page.slice(0, page.lastIndexOf("/")) : "", stem = page.slice(page.lastIndexOf("/") + 1);
  const hasText = (await readIfThere(`${PRIVATE}/${page}.md`)).trim() !== "";
  const store = `${LOCKED}/${page}.json`;
  let ok = true, payload: Sealed | null = null, why = "";

  // 1. the real page, whole: the page's own scripts (kept in _private, next to its text) are written into it
  if (hasText) {
    const own = new RegExp(`<script src="(${stem}/[^"]+)"[^>]*></script>`, "g");
    for (const src of [...html.matchAll(own)].map((m) => m[1])) {
      const code = (await Deno.readTextFile(`${PRIVATE}/${dir ? dir + "/" : ""}${src}`)).replace(/<\/script/gi, "<\\/script");
      html = html.replace(new RegExp(`<script src="${src.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*></script>`), () => `<script>\n${code}\n</script>`);
    }
  }

  // (steps 3 and 4 are written first because step 2 can finish early)
  async function publish(): Promise<boolean> {
    // 3. the page that is published: the same top of the page (nav bar, header image, title), then the
    //    password box. It carries none of the site's own scripts: they arrive with the real page when it is
    //    unlocked, and would clash if they had already run once. (So on a phone the menu button does nothing
    //    until then.) It does carry a list of the site's current style and script files: see "freshen" above.
    const assets = [...new Set([...html.matchAll(/(?:href|src)="([^"]*site_libs\/[^"]*)"/g)].map((m) => m[1]))];
    let shell = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");
    const head = shell.indexOf('id="title-block-header"'), start = shell.indexOf("</header>", head), end = shell.indexOf("</main>", start);
    if (head < 0 || start < 0 || end < 0) throw new Error(`lock: could not find where the text of ${page} starts and ends`);
    shell = shell.slice(0, start + "</header>".length) + gate(payload, assets, why) + shell.slice(end);
    shell = shell.replace("</head>", '<meta name="robots" content="noindex">\n</head>');
    await Deno.writeTextFile(file, shell);

    // 4. take its text out of the site search
    const searchFile = `${OUT}/search.json`;
    if (await exists(searchFile)) {
      const entries = JSON.parse(await Deno.readTextFile(searchFile)) as { href?: string; objectID?: string }[];
      const kept = entries.filter((e) => !(e.href || e.objectID || "").startsWith(`${page}.html`));
      if (kept.length !== entries.length) await Deno.writeTextFile(searchFile, JSON.stringify(kept));
    }
    return ok;
  }

  // 2. the encrypted copy of it
  const stored = await exists(store) ? JSON.parse(await Deno.readTextFile(store)) as Sealed : null;
  if (!hasText) {
    payload = stored;
    why = "its encrypted copy is missing from this build of the site";
    console.log(stored ? `lock: ${page} published from ${store.slice(ROOT.length + 1)}` : `lock: WARNING: ${page} has no text here and no ${store.slice(ROOT.length + 1)}, so it was published EMPTY`);
  } else if (!pass) {
    ok = false;
    why = "this copy of the site was built without its password";
    console.log(`lock: ${page} has no password, so it was published EMPTY`);
  } else {
    const before = stored ? await decrypt(stored, pass) : null;  // null: no copy yet, or the password changed
    if (before === html) {
      payload = stored;                                          // nothing changed: keep the copy we have
      console.log(`lock: locked ${page} (no change)`);
      return await publish();
    }
    payload = before === null ? await encrypt(html, pass) : await encrypt(html, pass, unb64(stored!.s));
    await Deno.mkdir(store.slice(0, store.lastIndexOf("/")), { recursive: true });
    await Deno.writeTextFile(store, JSON.stringify(payload) + "\n");
    console.log(`lock: locked ${page}. ${store.slice(ROOT.length + 1)} changed: commit it to publish this version`);
  }

  return await publish();
}

const pages = await protectedPages();
if (pages.length) {
  const pass = await password();
  let ok = true;
  for (const page of pages) ok = await lock(page, pass) && ok;
  if (!ok) {
    console.error("lock: no password found. Set WEBTEXT_PAGE_PASSWORD, or put the password in a file called .page-password in the project folder.");
    Deno.exit(1);
  }
}
