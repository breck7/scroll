#! /usr/bin/env node

const tap = require("tap")
const fs = require("fs")
const path = require("path")
const { Particle } = require("scrollsdk/products/Particle.js")
const { ScrollCli } = require("../scroll.js")
const { ScrollSetCLI } = require("../ScrollSetCLI.js")
const { Disk } = require("scrollsdk/products/Disk.node.js")
const { TestRacer } = require("scrollsdk/products/TestRacer.js")
const parsersParser = require("scrollsdk/products/parsers.nodejs.js")
const shell = require("child_process").execSync

const testParticles = {}

const testsFolder = path.join(__dirname)
const stampFolder = path.join(testsFolder, "testOutput")
const cli = new ScrollCli()

// cleanup in case it was built earlier:
if (Disk.exists(stampFolder)) fs.rmSync(stampFolder, { recursive: true })

testParticles.scrollVersion = async areEqual => {
  const version = require("../package.json").version
  const html = await cli.scrollToHtml("metaTags\nscrollVersionLink")
  areEqual(html.includes(`Built with Scroll v${version}`), true, "footer version matches package.json")
  areEqual(html.includes(`<meta name="generator" content="Scroll v${version}">`), true, "generator version matches package.json")
}

testParticles.twitterCreator = async areEqual => {
  const html = await cli.scrollToHtml("twitter @breckyunits\nmetaTags")
  areEqual(html.includes(`<meta name="twitter:creator" content="@breckyunits">`), true, "twitter setting emits twitter:creator in head")
  const start = html.indexOf("<head")
  const end = html.indexOf("</head>")
  areEqual(start > -1 && end > start && html.slice(start, end).includes(`<meta name="twitter:creator" content="@breckyunits">`), true, "twitter:creator is inside <head>")
}

testParticles.twitterPlayerMetaTags = async areEqual => {
  const expected = `<head>
<meta name="twitter:card" content="player">
<meta name="twitter:site" content="@breckyunits">
<meta name="twitter:title" content="Wheel of Fortune">
<meta name="twitter:description" content="A spinning wheel.">
<meta name="twitter:image" content="https://example.com/wheel.png">
<meta name="twitter:player" content="https://example.com/wheel.html">
<meta name="twitter:player:width" content="480">
<meta name="twitter:player:height" content="480">
</head>
<body>`
  const source = `permalink wheel.html
buildHtml
baseUrl https://example.com/
twitter @breckyunits
title Wheel of Fortune
description A spinning wheel.
twitterPlayerMetaTags
`
  const html = await cli.scrollToHtml(source)
  areEqual(html.includes(expected), true, "twitterPlayerMetaTags puts the 8 player card tags in <head> before <body>")
  areEqual(html.split("<body>").length, 2, "twitterPlayerMetaTags does not produce a double <body>")

  const withMetaTags = await cli.scrollToHtml(source.replace("buildHtml\n", "buildHtml\nmetaTags\n"))
  const head = withMetaTags.slice(withMetaTags.indexOf("<head"), withMetaTags.indexOf("</head>"))
  areEqual(head.includes(`<meta name="twitter:player" content="https://example.com/wheel.html">`), true, "twitterPlayerMetaTags lands inside an existing <head> from metaTags")
  areEqual(withMetaTags.split("<body>").length, 2, "no double <body> when metaTags is also present")
}

testParticles.tryScrollEditButton = async areEqual => {
  const source = `buildHtml
tryScrollEditButton
p Hello "world" & <tag> 100% #hash
`
  const html = await cli.scrollToHtml(source)
  const match = html.match(/href="https:\/\/try\.scroll\.surf\/#([^"]*)" class="doNotPrint abstractIconButtonParser" style="([^"]*)"/)
  areEqual(!!match, true, "tryScrollEditButton renders the edit badge linking to try.scroll.surf")
  areEqual(decodeURIComponent(match[1]), source, "decoding the href gives back the exact source")
  areEqual(match[2], "right:2rem;", "tryScrollEditButton sits top right like editButton")
}

testParticles.nativeCheckoutElements = async areEqual => {
  for (const tag of ["small", "summary", "output", "b", "i", "dt", "dd", "noscript"]) {
    const html = await cli.scrollToHtml(`${tag} Example
 id example`)
    areEqual(html, `<${tag} id="example" >Example</${tag}>`, `${tag} compiles as an element`)
  }
  const html = await cli.scrollToHtml(`dialog
 id cart
 aria-label Shopping cart
 aria-labelledby heading
 aria-describedby help
 aria-modal true
 aria-hidden false
 inert
 htmlHidden
 h2 Your cart
  id heading
 details
  id methods
  summary Payment options
   id summary
  small Includes shipping and tax.
   id help
  output $249
   id amount
   data-currency USD
 input
  id referral
  autocapitalize none
  spellcheck false
 dl
  id shipping
  dt Shipping
   id label
  dd Included
   id value`)
  areEqual(html.includes('<dialog id="cart" aria-label="Shopping cart" aria-labelledby="heading" aria-describedby="help" aria-modal="true" aria-hidden="false" inert hidden >'), true, "accessible dialog stays in the DOM")
  areEqual(html.includes('<details id="methods" ><summary id="summary" >Payment options</summary>'), true, "native disclosure nesting")
  areEqual(html.includes('<output id="amount" data-currency="USD" >$249</output>'), true, "output retains data attributes")
  areEqual(html.includes('<input id="referral" autocapitalize="none" spellcheck="false"  />'), true, "input attributes do not become visible paragraphs")
  areEqual(html.includes('<dl id="shipping" ><dt id="label" >Shipping</dt>\n<dd id="value" >Included</dd></dl>'), true, "definition list nesting")
  areEqual(await cli.scrollToHtml("div Omitted\n hidden"), "", "existing hidden behavior is preserved")
  areEqual(await cli.scrollToHtml("inlineCode account.near\n id address\n linkify false"), '<code id="address" >account.near</code>', "literal code element")
}

testParticles.compileAftertext = async areEqual => {
  const tests = [
    {
      text: `* Hello brave new world
 link home.com new
 bold brave new
 underline new world
 strike wor`,
      expected: `<p id="particle0" class="scrollParagraph">Hello <b>brave <u><a href="home.com">new</a></b> <s>wor</s>ld</u></p>`
    }
  ]

  tests.forEach(async example => {
    const result = await cli.scrollToHtml(example.text)
    areEqual(result, example.expected)
  })
}

testParticles.scrollParagraphParser = async areEqual => {
  // Arrange/Act
  const program = await cli.scrollToHtml(`* foo`)
  // Assert
  areEqual(program, `<p id="particle0" class="scrollParagraph">foo</p>`)
}

testParticles.linkOnly = async areEqual => {
  // Arrange/Act
  const program = await cli.scrollToHtml(`* https://particles.scroll.surf`)
  // Assert
  areEqual(program, `<p id="particle0" class="scrollParagraph"><a href="https://particles.scroll.surf" target="_blank">https://particles.scroll.surf</a></p>`)
}

testParticles.memeImage = async areEqual => {
  const html = await cli.scrollToHtml(`buildHtml
evolutionOfScroll.png
 meme Get in loser
  We're amending the Constitution
evolutionOfScroll.png
 meme Top <line> & "quotes"
  Bottom <line> & "quotes"`)
  areEqual(html.includes('<div class="scrollMeme"><a href="evolutionOfScroll.png"'), true, "wraps image in meme container")
  areEqual(html.includes('<div class="scrollMemeText scrollMemeTop">Get in loser</div>'), true, "renders top line")
  areEqual(html.includes(`<div class="scrollMemeText scrollMemeBottom">We're amending the Constitution</div>`), true, "renders bottom line")
  areEqual(html.includes(`<div class="scrollMemeText scrollMemeTop">Top &lt;line&gt; &amp; "quotes"</div>`), true, "escapes top line")
  areEqual(html.includes(`<div class="scrollMemeText scrollMemeBottom">Bottom &lt;line&gt; &amp; "quotes"</div>`), true, "escapes bottom line")
  areEqual(html.split("<style>").length, 2, "includes meme styles once per page")
  areEqual(html.includes("text-transform: uppercase"), true, "uppercases meme text")
}

testParticles.endSnippet = async areEqual => {
  // Arrange/Act
  const program = await cli.scrollToHtml(`Hi\nendSnippet`)
  // Assert
  areEqual(program.includes("endSnippet"), false, "should not print endSnippet")
}

testParticles.tableWithLinks = async areEqual => {
  const tests = [
    {
      text: `datatable
 delimiter ,
 printTable
 data
  name,nameLink
  Wikipedia,https://wikipedia.org`,
      contains: `<a href="https://wikipedia.org">`
    }
  ]

  tests.forEach(async example => {
    const result = await cli.scrollToHtml(example.text)
    areEqual(result.includes(example.contains), true)
  })
}

testParticles.test = async areEqual => {
  const cli = new ScrollCli()
  cli.verbose = false
  const result = await cli.testCommand()
  areEqual(result.includes("0 errors"), true)
}

testParticles.testAllScrollsInThisRepo = async areEqual => {
  const cli = new ScrollCli()
  cli.verbose = false
  const result = await cli.listCommand(path.join(__dirname, ".."))
  const dirs = Object.keys(result)
  for (let dir of dirs) {
    const result = await cli.testCommand(dir)
    areEqual(result.includes("0 errors"), true, `No errors in '${dir}'`)
  }
}

testParticles.inMemoryFileSystem = async areEqual => {
  // You could get all in folders with lodash.unique(Object.keys(this.files).map(filename => path.dirname(filename)))

  // Arrange
  const files = {
    "/header.scroll": "settings.scroll",
    "/settings.scroll": "* This should be imported",
    "/pages/about.scroll": `../header.scroll\ntitle About us
pParser
 extends scrollParagraphParser
 cue p
p A custom parser
buildHtml`
  }
  // Act
  const cli = new ScrollCli().silence()
  cli.initFs(files)
  await cli.buildFilesInFolder("/")
  await cli.buildFilesInFolder("/pages/")

  // Assert
  areEqual(files["/pages/about.html"].includes("This should be imported"), true, "In memory file system worked")
  areEqual(files["/pages/about.html"].includes(`<html lang="en">`), true, "HTML tag and lang attribute set to ensure hyphenation will work.")
}

testParticles.file = async areEqual => {
  const rootFolder = path.join(__dirname, "..")
  const cli = new ScrollCli().silence()
  const files = await cli.sfs.getFusedFilesInFolder(rootFolder, ".scroll")
  const releaseNotesFile = files.find(file => file.scrollProgram.permalink === "releaseNotes.html").scrollProgram

  areEqual(releaseNotesFile.permalink, "releaseNotes.html")
  areEqual(releaseNotesFile.asHtml.includes("Scroll the language is now called"), true)
  areEqual(releaseNotesFile.description, "A list of what has changed in Scroll releases.", "Meta description auto-generated if not specified.")
  areEqual(files[4].scrollProgram.permalink.endsWith(".html"), true)
}

testParticles.ensureNoErrorsInParser = async areEqual => {
  const DefaultScrollParser = cli.sfs.defaultParser
  const parserErrors = new parsersParser(new DefaultScrollParser().definition.asString).getAllErrors().map(err => err.toObject())
  if (parserErrors.length) console.log(parserErrors)
  areEqual(parserErrors.length, 0, "no errors in scroll standard library parsers")
}

testParticles.cli = async areEqual => {
  const cli = new ScrollCli()
  cli.verbose = false
  // Act/Assert
  areEqual(cli.helpCommand().includes("Available commands"), true)

  // Act/Assert
  areEqual(cli.deleteCommand().includes("delete"), true)

  // Act/Assert
  const result = await cli.buildCommand()
  areEqual(!!result, true)

  // Act/Assert
  const res2 = await cli.executeUsersInstructionsFromShell(["help"], false)
  areEqual(res2.includes("Available commands"), true)

  // Act
  const results = cli.findScrollsInDirRecursive(__dirname)
  // Assert
  areEqual(JSON.stringify(results).includes("scrollFileCount"), true, "list works")
}

testParticles.standalonePage = async areEqual => {
  // Arrange
  const file = cli.sfs.newFile(`title A standalone page
printTitle
* Blue sky`)
  // Act/Assert
  await file.singlePassFuse()
  const { asHtml, asTxt } = file.scrollProgram
  areEqual(asHtml.includes("Blue sky"), true)
  areEqual(asTxt.includes("A standalone page"), true)
}

testParticles.aBlankPage = async areEqual => {
  // Arrange/Act
  const html = await cli.scrollToHtml("")
  // Assert
  areEqual(html, ``)

  // Arrange
  const testHidden = await cli.scrollToHtml(`permalink blank.html
# Hello world
 hidden`)
  // Act/Assert
  areEqual(testHidden, `<!DOCTYPE html>\n<html lang="en">\n<body>\n\n</body>\n</html>`)
}

testParticles.baseUrl = async areEqual => {
  // Arrange
  const page = await cli.scrollToHtml(`baseUrl http://test.com/
metaTags
blog/screenshot.png`)
  // Act/Assert
  areEqual(page.includes("http://test.com/blog/screenshot.png"), true)
}

testParticles.scrollsetCli = areEqual => {
  // Arrange
  class PlanetsCli extends ScrollSetCLI {
    // baseFolder = __dirname
    // conceptsFolder = path.join(__dirname, "concepts")
    // parsersFile = "code/measures.parsers"
    // scrollSetName = "cancerdb"
    // compiledConcepts = "./cancerdb.json"
  }
  const planetsCli = new PlanetsCli()
  areEqual(!!planetsCli, true)
}

testParticles.format = async areEqual => {
  // Arrange
  const file = cli.sfs.newFile("")
  // Act/Assert
  await file.singlePassFuse()
  areEqual(file.scrollProgram.formatted, "", "format works")

  const file2 = cli.sfs.newFile(`# hi`)
  // Act/Assert
  await file2.singlePassFuse()
  areEqual(file2.scrollProgram.formatted, "# hi\n", "format works")
}

testParticles.outputFileNames = async areEqual => {
  // Arrange
  const file = cli.sfs.newFile("")
  // Act
  await file.singlePassFuse()
  // Assert
  areEqual(file.scrollProgram.outputFileNames.length, 0, "no outputFileNames in a blank file")

  // Arrange
  const file2 = cli.sfs.newFile(`buildHtml foo.html
buildTxt foo.txt
`)
  // Act
  await file2.singlePassFuse()
  // Assert
  areEqual(file2.scrollProgram.outputFileNames[1], "foo.txt")
}

testParticles.initCommand = async areEqual => {
  const tempFolder = path.join(__dirname, "tempFolderForTesting")

  try {
    fs.mkdirSync(tempFolder)
    const cli = new ScrollCli()
    cli.verbose = false

    // Act
    const result = await cli.initCommand(tempFolder)
    areEqual(fs.existsSync(path.join(tempFolder, "header.scroll")), true, "has header")

    const products = await cli.buildFilesInFolder(tempFolder)

    // Assert
    const helloWorldPath = path.join(tempFolder, "helloWorld.html")
    areEqual(Disk.read(helloWorldPath).includes("Built with Scroll"), true, "has message")
    areEqual(products.filter(name => name.endsWith(".html")).length, 2, "should have 2 html pages")
    areEqual(products.length, 7, "should have 7 total generated files")

    const scrollErrors = await cli.getErrorsInFolder(tempFolder)
    areEqual(scrollErrors.length, 0)
  } catch (err) {
    console.log(err)
  }
  fs.rmSync(tempFolder, { recursive: true })
}

testParticles.hodgePodge = async areEqual => {
  try {
    // Arrange/act
    const cli = new ScrollCli().silence()
    await cli.buildFilesInFolder(testsFolder)
    const groupPage = Disk.read(path.join(testsFolder, "snippets.html"))
    const autoPage = Disk.read(path.join(testsFolder, "autoTitle.html"))
    const sitemap = Disk.read(path.join(testsFolder, "sitemap.txt"))

    // Assert
    areEqual(groupPage.includes("NUM_SINKS"), false, "var substitution worked")
    areEqual(fs.existsSync(path.join(testsFolder, "snippets.html")), true, "should have snippets page")
    const expectedDate = require("dayjs")(fs.statSync(path.join(testsFolder, "autoTitle.scroll")).ctimeMs).format("MMMM D, YYYY")
    areEqual(autoPage.includes(`<div class="printDateParser">${expectedDate}</div>`), true, "should derive the date from the source file timestamp")
    areEqual(autoPage.includes("Auto Title"), true, "should have un camel cased title")
    areEqual(sitemap.includes("snippets.html"), true, "should have a sitemap")

    areEqual(fs.readFileSync(path.join(stampFolder, "scripts", "nested", "hello.js"), "utf8"), `console.log("Hello world")`)
  } catch (err) {
    console.log(err)
  }

  // Cleanup:
  fs.readdirSync(testsFolder)
    .filter(file => path.extname(file) === ".html" && !file.includes("htmlInclude"))
    .forEach(file => fs.unlinkSync(path.join(testsFolder, file)))

  fs.rmSync(stampFolder, { recursive: true })
}

const stripImported = str => {
  const particle = new Particle(str)
  particle.getParticles("imported").forEach(particle => particle.destroy())
  return particle.toString()
}

testParticles.inMemory = async equal => {
  // Arrange/Act/Assert
  const cli = new ScrollCli().silence()
  const files = {
    "/hello.scroll": "world",
    "/main.scroll": "import hello.scroll\nimport nested/test.scroll",
    "/nested/test.scroll": "ciao",
    "/nested/deep/relative.scroll": "import ../../hello.scroll\nimport ../test.scroll"
  }
  cli.initFs(files)
  const fused = await cli.sfs.getFusedFilesInFolder("/", "scroll")
  const mainResult = fused.find(file => file.filePath === "/main.scroll")
  equal(stripImported(mainResult.scrollProgram), "world\nciao")
  equal(mainResult.scrollProgram.toString().includes("exists true"), true)

  const relativeResult = await cli.sfs.getFusedFile("/nested/deep/relative.scroll")
  equal(stripImported(relativeResult.scrollProgram), "world\nciao")
}

testParticles.empty = async equal => {
  // Arrange
  const cli = new ScrollCli().silence()
  const files = {
    "/hello.scroll": "",
    "/main.scroll": "import hello.scroll\nhi"
  }
  cli.initFs(files)

  // Act
  const fused = await cli.sfs.getFusedFilesInFolder("/", "scroll")
  const mainResult = await cli.sfs.getFusedFile("/main.scroll")
  // Assert
  equal(stripImported(mainResult.scrollProgram), `\nhi`)
}

testParticles.nonExistant = async equal => {
  // Arrange/Act/Assert
  const cli = new ScrollCli().silence()
  const files = {
    "/main.scroll": "import env.scroll"
  }
  cli.initFs(files)
  const fused = await cli.sfs.getFusedFilesInFolder("/", "scroll")
  const result = await cli.sfs.getFusedFile("/main.scroll")
  equal(stripImported(result.scrollProgram.toString()), "")
  equal(result.scrollProgram.toString().includes("exists false"), true)
}

testParticles.footers = async equal => {
  // Arrange/Act/Assert
  const cli = new ScrollCli().silence()
  const files = {
    "/hello.scroll": `headerAndFooter.scroll
title Hello world
This is my content
`,
    "/headerAndFooter.scroll": `header.scroll
footer.scroll
 moveToFooter`,
    "/header.scroll": "printTitle",
    "/footer.scroll": "The end."
  }
  cli.initFs(files)
  await cli.sfs.getFusedFilesInFolder("/", "scroll")
  const result = await cli.sfs.getFusedFile("/hello.scroll")
  equal(result.scrollProgram.toString().includes("This is my content"), true)
  equal(result.scrollProgram.toString().endsWith("The end."), true, "ends with footer")
}

testParticles.circularImports = async equal => {
  const cli = new ScrollCli().silence()
  const files = {
    "/a.scroll": "b.scroll",
    "/b.scroll": "a.scroll",
    "/c.scroll": "c.scroll",
    "/d.scroll": "e.scroll\nf.scroll",
    "/e.scroll": "f.scroll",
    "/f.scroll": "g.scroll",
    "/g.scroll": ""
  }
  cli.initFs(files)
  const sfs = cli.sfs
  await sfs.getFusedFilesInFolder("/", "scroll")
  const result2 = await sfs.getFusedFile("/c.scroll")
  equal(result2.scrollProgram.toString().includes("circularImportError"), true, "Should have detected circularImports")
  const result = await sfs.getFusedFile("/a.scroll")
  equal(result.scrollProgram.toString().includes("circularImportError"), true, "Should have detected circularImports")
  const result3 = await sfs.getFusedFile("/d.scroll")
  equal(result3.scrollProgram.toString().includes("circularImportError"), false, "No circularImports detected")
}

testParticles.floorcraft = async areEqual => {
  const source = `datatable
 delimiter particles
 where shopLayout notEmpty
 floorcraft 2d
  layout shopLayout
  room Shop
   width 10ft
   depth 2m
 data
  bench
   width 4ft
   depth 61cm
   price 100
   watts 50
   shopLayout 0 0
  lamp
   width 6
   depth 6
   volts 120
   amps 0.5
   price 25.5
   shopLayout on bench
  spare
   price 999
   otherLayout 0 0`
  const parsers = fs.readFileSync(path.join(__dirname, "..", "microlangs", "floorcraft.parsers"), "utf8")
  const html = await cli.scrollToHtml(parsers + "\n" + source)
  areEqual(html.includes('<svg class="fc-sketch"'), true, "floorcraft renders a 2D sketch")
  areEqual(html.includes('viewBox="-34 -34 188 146.74"'), true, "room lengths convert ft and m to inches")
  areEqual(html.includes("<b>$125.50</b> total"), true, "prices add up, and where leaves out rows not in the layout")
  areEqual(html.includes("<b>110 W</b>"), true, "power comes from watts or volts × amps")
  areEqual(html.includes("on bench"), true, "a block can sit on another block")
  areEqual(html.includes("data-fc-3d"), false, "floorcraft 2d skips the 3D view")
}

testParticles.timeseries = async areEqual => {
  const source = `datatable
 data
  date,mitchellh,breck7,torvalds,note
  2026-12-04,51,5,15,a
  2026-12-05,16,11,9,b
  2026-12-06,5,9,8,c
 timeseries
  x date
  y mitchellh breck7 torvalds
  title Commits per day
  colors #ff0000 #00ff00 #0000ff
  window 2
  curve linear
  area
  facet`
  const html = await cli.scrollToHtml(source)
  areEqual(html.includes('<script src=".timeseries.js"><\/script>'), true, "timeseries loads its library")
  areEqual(html.includes('<script src=".plot.js"><\/script>'), true, "timeseries loads Observable Plot")
  areEqual(html.includes("ScrollTimeSeries.render("), true, "timeseries renders a chart")
  const options = JSON.parse(html.match(/d3\.autoType\), (\{.*\}\))<\/script>/)[1].slice(0, -1))
  areEqual(options.y.join(" "), "mitchellh breck7 torvalds", "y can list several columns")
  areEqual(options.colors.join(" "), "#ff0000 #00ff00 #0000ff", "colors are passed through")
  areEqual(options.title, "Commits per day", "title is passed through")
  areEqual(options.window, "2", "window is passed through")
  areEqual(options.curve, "linear", "curve is passed through")
  areEqual(options.area && options.facet && !options.stack, true, "flags are detected")
  areEqual(html.includes("mitchellh,breck7,torvalds,note") && html.includes(",51,5,15,a"), true, "the table is embedded as CSV")
  // Pure logic in the browser library
  const lib = fs.readFileSync(path.join(__dirname, "..", "external", ".timeseries.js"), "utf8")
  const window = {}
  new Function("window", lib)(window)
  const { resolve } = window.ScrollTimeSeries
  const rows = [
    { date: 1796342400000, a: 1, b: 2, name: "x" },
    { date: 1796256000000, a: 3, b: null, name: "y" }
  ]
  const resolved = resolve(rows, {})
  areEqual(resolved.x, "date", "the first column is the x axis")
  areEqual(resolved.series.join(" "), "a b", "all numeric columns become series; text columns are skipped")
  areEqual(resolved.sorted[0].date instanceof Date, true, "epoch millisecond dates become Dates")
  areEqual(resolved.sorted[0].date.toISOString(), "2026-12-03T00:00:00.000Z", "rows are sorted by date")
  areEqual(resolve(rows, { y: ["b"] }).series.join(" "), "b", "y picks the series")
  areEqual(resolve(rows, { y: ["nope"] }).series.join(" "), "a b", "unknown y columns fall back to all numeric columns")
}

testParticles.systemTheme = async areEqual => {
  const cli = new ScrollCli().silence()
  const html = await cli.scrollToHtml("theme system\n# Hello")
  areEqual(html.includes('href=".system.css"'), true, "theme system links its stylesheet")
  areEqual(html.indexOf(".system.css") < html.indexOf(".scroll.css"), true, "the theme loads before the base stylesheet")
  const css = fs.readFileSync(path.join(__dirname, "..", "external", ".system.css"), "utf8")
  areEqual(css.includes("color-scheme: light dark"), true, "system follows the OS light or dark setting by default")
  areEqual(css.includes("light-dark("), true, "each color is defined once for both modes")
  areEqual(css.includes(':root[data-theme="dark"]') && css.includes(':root[data-theme="light"]'), true, "data-theme on html overrides the OS setting")
  const demo = fs.readFileSync(path.join(__dirname, "system.scroll"), "utf8")
  areEqual(demo.includes('localStorage.setItem("theme"') && demo.includes("toggleTheme()"), true, "the demo shows a toggle that saves the choice")
}

testParticles.microlangsImports = async areEqual => {
  // "microlangs/x" resolves next to the importing file first, then falls back to the microlangs folder of the Scroll that is running.
  const folder = fs.mkdtempSync(path.join(require("os").tmpdir(), "scrollMicrolangs"))
  const fallbackFolder = fs.mkdtempSync(path.join(require("os").tmpdir(), "scrollMicrolangsFallback"))
  const packageContacts = path.join(__dirname, "..", "microlangs", "contacts.parsers")
  const cli = new ScrollCli().silence()
  const load = async (filename, code) => {
    fs.writeFileSync(filename, code)
    const file = await cli.sfs.getFusedFile(filename)
    await file.scrollProgram.load()
    return file.scrollProgram
  }

  // Fallback: no local microlangs folder, so the package one is used. Separate temp folder, because the file system caches missing files.
  const fallback = await load(path.join(fallbackFolder, "fallback.scroll"), "buildHtml\nmicrolangs/contacts.parsers\n")
  areEqual(fallback.getAllErrors().length, 0, "microlangs/ import falls back to the running Scroll's microlangs folder")
  areEqual(fallback.toString().includes("useParserPool " + packageContacts), true, "contacts microlang parser pool is loaded from the package microlangs folder")

  // Local wins: a microlangs folder next to the importing file is used instead of the package one.
  fs.mkdirSync(path.join(folder, "microlangs"))
  const localContacts = path.join(folder, "microlangs", "contacts.parsers")
  fs.writeFileSync(localContacts, fs.readFileSync(packageContacts, "utf8"))
  const local = await load(path.join(folder, "local.scroll"), "buildHtml\nmicrolangs/contacts.parsers\n")
  areEqual(local.getAllErrors().length, 0, "local microlangs/ import has no errors")
  areEqual(local.toString().includes("useParserPool " + localContacts), true, "a local microlangs folder wins over the package one")

  // Missing everywhere: the local folder has no such file and neither does the package. The error names the local path, as before.
  const missing = await load(path.join(folder, "missing.scroll"), "microlangs/doesNotExist.parsers\n")
  const missingErrors = missing.getAllErrors()
  areEqual(missingErrors.length, 1, "missing microlangs file is an error")
  areEqual(missing.toString().includes("imported " + path.join(folder, "microlangs", "doesNotExist.parsers")), true, "missing everywhere reports the local path")
  fs.rmSync(folder, { recursive: true })
  fs.rmSync(fallbackFolder, { recursive: true })
}

testParticles.quickImports = async equal => {
  // Arrange/Act/Assert
  const cli = new ScrollCli().silence()
  const files = {
    "/hello.scroll": "world",
    "/main": "hello.scroll\nnested/test.scroll",
    "/nested/test.scroll": "ciao",
    "/nested/a": "test.scroll",
    "/nested/deep/relative": "../../hello.scroll\n../test.scroll"
  }
  cli.initFs(files)
  const sfs = cli.sfs
  equal(sfs.dirname("/"), "/")

  const [aResult, mainResult, relativeResult] = await Promise.all([sfs.getFusedFile("/nested/a"), sfs.getFusedFile("/main"), sfs.getFusedFile("/nested/deep/relative")])
  equal(stripImported(aResult.scrollProgram.toString()), "ciao")
  equal(stripImported(mainResult.scrollProgram.toString()), "world\nciao")
  equal(stripImported(relativeResult.scrollProgram.toString()), "world\nciao")

  // FileAPI
  // Arrange
  const file = sfs.newFile(files["/main"], "/main")
  equal(file.scrollProgram.toString(), "")
  // Act
  // TODO: make this singlePassFuse
  await file.singlePassFuse()
  // Assert
  equal(stripImported(file.scrollProgram.toString()), "world\nciao")
}

if (module && !module.parent) TestRacer.testSingleFile(__filename, testParticles)

module.exports = { testParticles }
