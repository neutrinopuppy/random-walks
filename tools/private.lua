-- The first half of locking pages behind a password: see tools/lock.ts for the whole story.
--
-- A locked page (one with `protected: true` in its top block) keeps its text outside the repository, in
-- _private/<folder>/<page>.md. This runs on every page before anything else. If the page is locked and its
-- text is on this computer, the text is read in here, exactly as if it had been written in the page itself.
-- If the text is not here (GitHub, or a fresh copy of the repository) the page is simply built empty, and
-- tools/lock.ts fills it with the encrypted copy from locked/.

function Pandoc(doc)
  if not doc.meta.protected then return nil end
  local root = quarto.project.directory
  local rel = quarto.doc.input_file
  if root and rel:sub(1, #root) == root then rel = rel:sub(#root + 2) end
  rel = rel:gsub("\\", "/"):gsub("%.qmd$", "")
  local f = io.open(root .. "/_private/" .. rel .. ".md", "r")
  if not f then return nil end
  local text = f:read("*a")
  f:close()
  doc.blocks:extend(pandoc.read(text, "markdown").blocks)
  return doc
end
