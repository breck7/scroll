// Scroll "timeseries" chart. Requires d3 (.d3.js) and Observable Plot (.plot.js).
// ScrollTimeSeries.render(hostElement, rows, options) draws one colored line per numeric column
// against a date column, with a clickable legend, a shared hover tooltip, and responsive sizing.
window.ScrollTimeSeries = (() => {
  const PALETTE = ["#6366f1", "#f59e0b", "#10b981", "#ef4444", "#06b6d4", "#ec4899", "#84cc16", "#8b5cf6", "#f97316", "#14b8a6"]
  const STYLES = [
    ".scrollTimeSeries{margin:1.5em 0;max-width:100%}",
    ".scrollTimeSeries .tsTitle{font-size:1.25em;font-weight:700;line-height:1.2}",
    ".scrollTimeSeries .tsSubtitle{opacity:.65;font-size:.9em;margin-top:.2em}",
    ".scrollTimeSeries .tsLegend{display:flex;flex-wrap:wrap;gap:.4em .5em;margin:.8em 0 .3em}",
    ".scrollTimeSeries .tsKey{display:inline-flex;align-items:center;gap:.45em;padding:.2em .75em .2em .55em;border:1px solid rgba(128,128,128,.35);border-radius:999px;background:transparent;color:inherit;font:inherit;font-size:.85em;cursor:pointer;transition:opacity .15s,border-color .15s}",
    ".scrollTimeSeries .tsKey i{width:.7em;height:.7em;border-radius:50%;background:var(--c);box-sizing:border-box}",
    ".scrollTimeSeries .tsKey:hover{border-color:var(--c)}",
    ".scrollTimeSeries .tsKey[aria-pressed=false]{opacity:.5}",
    ".scrollTimeSeries .tsKey[aria-pressed=false] i{background:transparent;box-shadow:inset 0 0 0 2px var(--c)}",
    ".scrollTimeSeries .tsChart svg{display:block;max-width:100%;overflow:visible}",
    ".scrollTimeSeries .tsCaption{opacity:.6;font-size:.8em;margin-top:.5em}",
    ".scrollTimeSeries .tsError{color:#b91c1c;font-family:monospace;font-size:.85em}"
  ].join("\n")
  const isNumber = value => typeof value === "number" && Number.isFinite(value)
  const isDate = value => value instanceof Date && !isNaN(value)
  const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0)
  const backgroundOf = element => {
    for (let node = element; node; node = node.parentElement) {
      const color = getComputedStyle(node).backgroundColor
      if (color && color !== "transparent" && !/,\s*0\)$/.test(color)) return color
    }
    return "#ffffff"
  }
  const addStyles = () => {
    if (document.getElementById("scrollTimeSeriesStyles")) return
    const style = document.createElement("style")
    style.id = "scrollTimeSeriesStyles"
    style.textContent = STYLES
    document.head.appendChild(style)
  }
  const div = (className, text) => {
    const element = document.createElement("div")
    element.className = className
    if (text) element.textContent = text
    return element
  }
  // Pick the date column (default: first column) and the series (default: every other numeric column).
  const resolve = (rows, options) => {
    const keys = rows.length ? Object.keys(rows[0]) : []
    const x = keys.includes(options.x) ? options.x : keys[0]
    const missing = value => value === null || value === undefined || value === ""
    const given = (options.y || []).filter(key => keys.includes(key) && key !== x)
    const series = given.length ? given : keys.filter(key => key !== x && rows.some(row => isNumber(row[key])) && rows.every(row => missing(row[key]) || isNumber(row[key])))
    // Scroll parses date columns into epoch milliseconds; turn those back into Dates.
    const epoch = rows.length > 0 && rows.every(row => missing(row[x]) || (isNumber(row[x]) && row[x] > 1e11 && row[x] < 1e14))
    const dated = epoch ? rows.map(row => ({ ...row, [x]: missing(row[x]) ? row[x] : new Date(row[x]) })) : rows
    const sorted = dated.slice().sort((a, b) => compare(a[x], b[x]))
    return { x, series, sorted }
  }
  const render = (host, rows, options = {}) => {
    addStyles()
    host.classList.add("scrollTimeSeries")
    host.replaceChildren()
    const { x, series, sorted } = resolve(rows, options)
    if (!series.length) {
      host.appendChild(div("tsError", "timeseries: no numeric columns found to plot."))
      return
    }
    const palette = options.colors && options.colors.length ? options.colors : PALETTE
    const colors = series.map((name, index) => palette[index % palette.length])
    const colorOf = Object.fromEntries(series.map((name, index) => [name, colors[index]]))
    const hidden = new Set()
    if (options.title) host.appendChild(div("tsTitle", options.title))
    if (options.subtitle) host.appendChild(div("tsSubtitle", options.subtitle))
    const legend = div("tsLegend")
    if (series.length > 1 && options.legend !== false) {
      host.appendChild(legend)
      series.forEach(name => {
        const button = document.createElement("button")
        button.type = "button"
        button.className = "tsKey"
        button.title = "Click to show or hide " + name
        button.setAttribute("aria-pressed", "true")
        button.style.setProperty("--c", colorOf[name])
        button.innerHTML = "<i></i>"
        button.appendChild(document.createTextNode(name))
        button.addEventListener("click", () => {
          if (hidden.has(name)) hidden.delete(name)
          else if (hidden.size < series.length - 1) hidden.add(name)
          button.setAttribute("aria-pressed", String(!hidden.has(name)))
          redraw()
        })
        legend.appendChild(button)
      })
    }
    const chart = div("tsChart")
    host.appendChild(chart)
    if (options.caption) host.appendChild(div("tsCaption", options.caption))
    const dateFormat = d3.utcFormat("%a, %b %-d, %Y")
    const formatX = value => (isDate(value) ? dateFormat(value) : String(value))
    const formatNumber = value => (isNumber(value) ? value.toLocaleString() : "–")
    const draw = () => {
      const visible = series.filter(name => !hidden.has(name))
      const width = Math.max(280, Math.round(chart.clientWidth || host.clientWidth || 720))
      const facet = !!options.facet
      const stack = !!options.stack && !facet
      const curve = options.curve || "monotone-x"
      const windowSize = parseInt(options.window) > 1 ? parseInt(options.window) : 0
      const long = visible.flatMap(name => sorted.filter(row => isNumber(row[name])).map(row => ({ x: row[x], series: name, value: row[name] })))
      const wide = sorted.map(row => {
        const values = visible.map(name => row[name]).filter(isNumber)
        const total = values.reduce((sum, value) => sum + value, 0)
        return { ...row, x: row[x], top: stack ? total : values.length ? Math.max(...values) : 0 }
      })
      const lowest = long.length ? Math.min(...long.map(row => row.value)) : 0
      const highest = long.length ? Math.max(...long.map(row => row.value)) : 1
      const zero = options.zero === false ? false : stack || !!options.area || (lowest >= 0 && lowest <= highest * 0.6)
      const dates = long.length && isDate(long[0].x)
      const height = options.height ? parseInt(options.height) : facet ? visible.length * 130 + 50 : Math.round(Math.max(260, Math.min(460, width * 0.5)))
            const pointer = { x: "x", y: "value", z: "series" }
      const lineStyle = { strokeLinecap: "round", strokeLinejoin: "round", curve }
      const marks = []
      if (facet) marks.push(Plot.frame({ strokeOpacity: 0.12 }))
      if (zero) marks.push(Plot.ruleY([0], { stroke: "currentColor", strokeOpacity: 0.35 }))
      const where = facet ? { fy: "series" } : {}
      if (stack) {
        marks.push(Plot.areaY(long, Plot.stackY({ x: "x", y: "value", z: "series", fill: "series", fillOpacity: 0.85, stroke: "var(--plot-background)", strokeWidth: 1, curve })))
      } else {
        if (options.area) marks.push(Plot.areaY(long, { x: "x", y1: 0, y2: "value", z: "series", fill: "series", fillOpacity: facet ? 0.18 : 0.12, curve, ...where }))
        marks.push(Plot.lineY(long, { ...pointer, stroke: "series", strokeWidth: windowSize ? 1.5 : 2.5, strokeOpacity: windowSize ? 0.35 : 1, ...lineStyle, ...where }))
        if (windowSize) marks.push(Plot.lineY(long, Plot.windowY({ k: windowSize, anchor: "end" }, { ...pointer, stroke: "series", strokeWidth: 3.5, ...lineStyle, ...where })))
        if (long.length <= 600) marks.push(Plot.dot(long, { x: "x", y: "value", fill: "series", stroke: "var(--plot-background)", strokeWidth: 1.5, r: windowSize ? 2.5 : 4, ...where }))
      }
      if (facet) {
        marks.push(Plot.text(visible.map(name => ({ series: name })), { fy: "series", text: "series", fill: "series", frameAnchor: "top-left", dx: 10, dy: 10, fontWeight: 700, fontSize: 13 }))
        marks.push(Plot.ruleX(long, Plot.pointerX({ x: "x", fy: "series", stroke: "currentColor", strokeOpacity: 0.3 })))
        marks.push(Plot.dot(long, Plot.pointerX({ x: "x", y: "value", fy: "series", fill: "series", stroke: "var(--plot-background)", strokeWidth: 2, r: 6 })))
        marks.push(Plot.tip(long, Plot.pointerX({ x: "x", y: "value", fy: "series", title: row => row.series + "\n" + formatX(row.x) + ": " + formatNumber(row.value) })))
      } else {
        marks.push(Plot.ruleX(wide, Plot.pointerX({ x: "x", stroke: "currentColor", strokeOpacity: 0.3 })))
        if (!stack) visible.forEach(name => marks.push(Plot.dot(long.filter(row => row.series === name), Plot.pointerX({ x: "x", y: "value", fill: colorOf[name], stroke: "var(--plot-background)", strokeWidth: 2, r: 6 }))))
        marks.push(Plot.tip(wide, Plot.pointerX({ x: "x", y: "top", title: row => formatX(row.x) + "\n" + visible.map(name => name + ": " + formatNumber(row[name])).join("\n") })))
      }
      // Daily data: label every day when there is room, otherwise let Plot choose.
      const days = dates ? long.map(row => row.x.getTime()) : []
      const daily = dates && days.length > 1 && days.every(time => time % 86400000 === 0)
      const span = daily ? (Math.max(...days) - Math.min(...days)) / 86400000 : 0
      const xTicks = daily && span > 0 && span <= Math.floor((width - 80) / 56) ? d3.utcDay : undefined
      const figure = Plot.plot({
        width,
        height,
        marginLeft: 46,
        marginRight: 24,
        marginTop: options.yLabel ? 34 : 14,
        marginBottom: 32,
        style: { background: "transparent", fontSize: "12px", fontFamily: "inherit", overflow: "visible", "--plot-background": backgroundOf(host) },
        color: { domain: series, range: colors },
        x: { type: dates ? "utc" : undefined, label: null, grid: false, ticks: xTicks, tickFormat: xTicks ? d3.utcFormat("%b %-d") : undefined },
        y: { label: options.yLabel || null, grid: true, nice: true, zero, insetTop: facet ? 20 : 0 },
        fy: facet ? { domain: visible, axis: null } : undefined,
        marks
      })
      chart.replaceChildren(figure)
    }
    const safeDraw = () => {
      try {
        draw()
      } catch (error) {
        chart.replaceChildren(div("tsError", "timeseries: " + error.message))
      }
    }
    const redraw = safeDraw
    let lastWidth = 0
    if (window.ResizeObserver)
      new ResizeObserver(() => {
        const width = Math.round(chart.clientWidth)
        if (!width || width === lastWidth) return
        lastWidth = width
        redraw()
      }).observe(chart)
    safeDraw()
    return { redraw }
  }
  return { render, resolve, PALETTE }
})()
