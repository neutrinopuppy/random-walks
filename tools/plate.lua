-- Runs on every page. Two jobs:
--   1. point the page at its header plate (assets/plates/<folder>-<file>.jpg, drawn by tools/plates.py)
--   2. on textbook chapters, add "previous / next chapter" links within the same sequence folder, ordered by
--      the `chapter:` number in each file

local function read(path)
  local f = io.open(path, "r")
  if not f then return nil end
  local s = f:read("*a")
  f:close()
  return s
end

local function project_relative(path)
  local root = quarto.project.directory
  if root and path:sub(1, #root) == root then
    path = path:sub(#root + 2)
  end
  return (path:gsub("\\", "/"))
end

local function chapters(dir)
  local list = {}
  for _, name in ipairs(pandoc.system.list_directory(dir)) do
    if name:match("%.qmd$") and name ~= "index.qmd" and not name:match("^_") then
      local text = read(dir .. "/" .. name) or ""
      local front = text:match("^%-%-%-\n(.-)\n%-%-%-") or ""
      local n = tonumber(front:match("\nchapter:%s*([%d%.]+)") or front:match("^chapter:%s*([%d%.]+)"))
      local title = front:match("\ntitle:%s*(.-)\n") or front:match("^title:%s*(.-)\n") or name
      title = title:gsub('^"(.*)"$', "%1"):gsub("^'(.*)'$", "%1")
      if n then
        list[#list + 1] = { n = n, title = title, href = (name:gsub("%.qmd$", ".html")) }
      end
    end
  end
  table.sort(list, function(a, b) return a.n < b.n end)
  return list
end

local function escape(s)
  return (s:gsub("&", "&amp;"):gsub("<", "&lt;"):gsub(">", "&gt;"))
end

local nav = nil

function Meta(meta)
  local rel = project_relative(quarto.doc.input_file)
  local slug = rel:gsub("%.qmd$", ""):gsub("/", "-")
  local offset = quarto.project.offset or "."
  meta.plate = offset .. "/assets/plates/" .. slug .. ".jpg"
  -- the line under the title: what a page builds on, and the date on pages that are not chapters
  if meta.prereqs or (meta.date and not meta.chapter) then meta["wt-meta"] = true end

  if rel:match("^textbook/") and meta.chapter then
    local here = rel:match("([^/]+)%.qmd$") .. ".html"
    local folder = rel:match("^(.*)/[^/]+$")        -- the chapter's own sequence folder
    local list = chapters(quarto.project.directory .. "/" .. folder)
    for i, c in ipairs(list) do
      if c.href == here then
        local prev, nxt = list[i - 1], list[i + 1]
        local html = '<nav class="wt-chapnav" aria-label="Chapters">'
        html = html .. (prev and ('<a class="wt-prev" href="' .. prev.href .. '"><span>Previous</span>' .. escape(prev.title) .. "</a>") or "<span></span>")
        html = html .. (nxt and ('<a class="wt-next" href="' .. nxt.href .. '"><span>Next</span>' .. escape(nxt.title) .. "</a>") or "<span></span>")
        nav = html .. "</nav>"
      end
    end
  end
  return meta
end

function Pandoc(doc)
  if nav then
    doc.blocks:insert(pandoc.RawBlock("html", nav))
  end
  return doc
end

return { { Meta = Meta }, { Pandoc = Pandoc } }
