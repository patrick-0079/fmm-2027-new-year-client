export type Pair = [number, number]
export type Ink = ReturnType<typeof inkTools>

// Illustrated symbols are drawn once in map metres. Only pins, wayfinding
// and labels repaint at screen resolution when the map is moved.
export function inkTools(c: CanvasRenderingContext2D) {
  c.lineCap = c.lineJoin = 'round'
  const ink = '#31496d',
    rim = '#9db6d6',
    cream = '#fff4d7',
    river = '#479abd'
  function rect(cx: number, cz: number, w: number, h: number, color: string, r = 0) {
    c.beginPath()
    c.roundRect(cx - w / 2, cz - h / 2, w, h, r)
    c.fillStyle = color
    c.fill()
  }
  function dot(cx: number, cz: number, r: number, color: string) {
    c.beginPath()
    c.arc(cx, cz, r, 0, Math.PI * 2)
    c.fillStyle = color
    c.fill()
  }
  function line(color: string, width: number, ...points: Pair[]) {
    c.beginPath()
    for (const [cx, cz] of points) c.lineTo(cx, cz)
    c.lineWidth = width
    c.strokeStyle = color
    c.stroke()
  }
  function polygon(color: string, ...points: Pair[]) {
    c.beginPath()
    for (const [cx, cz] of points) c.lineTo(cx, cz)
    c.closePath()
    c.fillStyle = color
    c.fill()
  }
  function pine(cx: number, cz: number, scale = 1) {
    c.save()
    c.translate(cx, cz)
    c.scale(scale, scale)
    rect(0, 1.6, 0.61, 1.8, '#855c63')
    for (const [i, w] of [
      [1.6, 1.7],
      [0.4, 1.38],
      [-0.68, 1.035],
    ]) {
      polygon('#2a6576', [-w, i], [0, i - 2.28], [w, i])
      polygon('#58a3a3', [-w, i], [0, i - 2.28], [0, i - 0.33])
    }
    polygon(
      '#fffefd',
      [-0.93, -0.88],
      [0, -3.13],
      [0.91, -0.88],
      [0.13, -1.26],
      [-0.18, -0.91],
      [-0.36, -1.27]
    )
    c.restore()
  }
  function flower(x: number, z: number, r: number, color: string) {
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 0.4 + 0.93
      dot(x + Math.cos(a) * r, z + Math.sin(a) * r, 0.8 * r, color)
    }
    dot(x, z, 0.65 * r, '#ffcb54')
  }
  function lodge(cx: number, cz: number, r: number, roof: string) {
    c.save()
    c.translate(cx, cz)
    c.scale(r, r)
    rect(0, 1.05, 7.62, 4.49, ink, 0.36)
    rect(0, 0.807, 6.92, 4.08, '#ffe4b9', 0.2)
    rect(1.974, -2.36, 0.907, 2.52, ink)
    rect(0, -0.49, 8.81, 2.45, ink, 0.26)
    polygon(ink, [-4.42, -0.24], [-2.893, -3.418], [2.846, -3.418], [4.42, -0.24])
    polygon(roof, [-4.04, 0.23], [-2.676, -3.05], [2.623, -3.05], [4.04, 0.23])
    line('#fffbef', 0.721, [-3.27, -1.95], [-2.642, -3.049], [2.61, -3.049], [3.04, -2.38])
    rect(0, 1.99, 1.452, 2.252, '#814458', 0.27)
    for (const dir of [-1, 1]) {
      rect(dir * 2.136, 1.557, 1.387, 1.448, '#a95d47', 0.141)
      rect(dir * 2.136, 1.557, 0.952, 0.97, '#ffcd64')
    }
    c.restore()
  }

  const gold = '#ffd173',
    berry = '#e05569',
    foam = '#b8f2ff'
  function ring(x: number, z: number, r: number, width: number, color: string) {
    c.beginPath()
    c.arc(x, z, r, 0, Math.PI * 2)
    c.lineWidth = width
    c.strokeStyle = color
    c.stroke()
  }
  function star(x: number, z: number, r: number, color = gold) {
    const points: Pair[] = []
    for (let i = 0; i < 10; i++) {
      const s = r * (i % 2 ? 0.48 : 1),
        a = (i * Math.PI) / 5
      points.push([x + s * Math.sin(a), z - s * Math.cos(a)])
    }
    polygon(color, ...points)
  }
  function trail(points: Pair[], color = cream, width = 0.34, space = 0.51) {
    c.setLineDash([space * 0.83, space])
    line(color, width, ...points)
    c.setLineDash([])
  }
  function bridge(x: number, z: number, vertical = false, length = 6.44, depth = 3.43) {
    c.save()
    c.translate(x, z)
    if (vertical) c.rotate(Math.PI / 2)
    rect(0, 0, length, depth, ink, 0.38)
    const n = Math.ceil(length / 0.9),
      w = (length - 0.48) / n
    for (let i = 0; i < n; i++)
      rect((i - (n - 1) / 2) * w, 0, w - 0.117, depth - 0.54, i % 2 ? gold : '#eb9961', 0.08)
    for (const dx of [-1, 1])
      for (const dz of [-1, 1]) dot(dx * (length / 2 - 0.23), dz * (depth / 2 - 0.13), 0.267, cream)
    c.restore()
  }
  function rail(points: Pair[], scale = 1, color = ink) {
    line(color, 1.41 * scale, ...points)
    line('#98bed1', 0.68 * scale, ...points)
    trail(points, cream, 0.79 * scale, 1.033 * scale)
  }
  function wheel(x: number, z: number, r: number) {
    for (const s of [-1, 1]) line(ink, r * 0.142, [x, z], [x + r * s * 0.63, z + r * 1.29])
    ring(x, z, r, r * 0.21, ink)
    ring(x, z, r, r * 0.137, berry)
    for (let i = 0; i < 10; i++) {
      const a = i * Math.PI * 0.2,
        u = x + Math.sin(a) * r,
        v = z + Math.cos(a) * r
      line(ink, r * 0.054, [x, z], [u, v])
      dot(u, v, r * 0.188, ink)
      dot(u, v, r * 0.123, [cream, '#81ecd5', gold, '#ff8a83'][i % 4])
    }
    dot(x, z, r * 0.31, ink)
    star(x, z, r * 0.27)
  }
  function clock(x: number, z: number, r = 2.43) {
    dot(x, z, r * 1.26, ink)
    dot(x, z, r, cream)
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6
      dot(x + r * 0.83 * Math.cos(a), z + r * 0.83 * Math.sin(a), r * 0.055, berry)
    }
    line(ink, r * 0.161, [x, z - r * 0.61], [x, z], [x + r * 0.41, z + r * 0.28])
  }
  function lantern(x: number, z: number, r: number) {
    rect(x, z, r * 1.24, r * 2.74, ink, 0.1 * r)
    rect(x, z + 1.671 * r, 0.311 * r, 0.96 * r, berry)
    rect(x, z, 2.34 * r, 2.06 * r, ink, 0.85 * r)
    rect(x, z, 1.98 * r, 1.674 * r, '#ef4a62', 0.721 * r)
    rect(x, z, 0.923 * r, 1.746 * r, '#ff9f55', 0.412 * r)
    for (const s of [-1, 1]) rect(x, z + s * r * 1.074, 1.014 * r, 0.224 * r, gold)
  }
  function book(x: number, z: number, s: number) {
    c.save()
    c.translate(x, z)
    c.scale(s, s)
    c.rotate(-0.169)
    rect(0, 0, 6.5, 4.2, ink, 0.42)
    for (const d of [-1, 1]) {
      rect(d * 1.47, -0.394, 2.758, 3.49, cream, 0.295)
      for (let j = -1; j <= 1; j++) rect(d * 1.47, -0.447 + j * 0.68, 1.642, 0.228, '#c98c75', 0.117)
    }
    polygon(berry, [0.421, -2.085], [1.183, -2.085], [1.183, 0.12], [0.801, -0.273], [0.421, 0.12])
    c.restore()
  }
  function tower(x: number, z: number, s: number, roof = berry) {
    c.save()
    c.translate(x, z)
    c.scale(s, s)
    rect(0, 1.02, 4.32, 5.785, ink, 0.32)
    rect(0, 1.26, 3.451, 4.326, '#ffdfa4')
    polygon(ink, [-2.69, -1.06], [0, -5.07], [2.69, -1.06])
    polygon(roof, [-1.96, -1.491], [0, -4.348], [1.96, -1.491])
    rect(0, 2.431, 1.23, 1.992, '#915579', 0.276)
    for (const x of [-1.112, 1.112]) rect(x, 0.267, 0.54, 1.012, '#6083a2', 0.142)
    star(0, -4.64, 0.932)
    c.restore()
  }
  function crystal(x: number, z: number, r: number, color: string) {
    const shape = (s: number, c: string) =>
      polygon(c, [x, z - r * 1.36 * s], [x + 0.79 * r * s, z], [x, z + 1.04 * r * s], [x - 0.79 * r * s, z])
    shape(1, ink)
    shape(0.81, color)
    polygon('#e3fcfc', [x, z - r * 1.07], [x, z + 0.423 * r], [x - 0.514 * r, z])
  }
  function whale(x: number, z: number, s: number) {
    c.save()
    c.translate(x, z)
    c.scale(s, s)
    polygon(ink, [2, 0], [5, -1], [4.69, -2.529], [5.21, -1.982], [6.69, -1.93], [4.88, 0.318], [2, 0.97])
    polygon(
      '#91ccf8',
      [2, 0],
      [5.34, -0.684],
      [5.013, -1.83],
      [5.27, -1.539],
      [5.916, -1.658],
      [4.82, 0],
      [2, 0.58]
    )
    rect(-0.35, -0.416, 7.08, 4.48, ink, 2.38)
    rect(-0.37, -0.4, 6.362, 3.734, foam, 1.94)
    rect(-0.63, 0.447, 5.85, 1.85, '#f7ffff', 1.12)
    dot(-2.309, -0.481, 0.321, ink)
    dot(-2.391, 0.219, 0.237, '#ff8a99')
    star(0.37, -0.66, 0.729, '#5a8dc0')
    line(ink, 0.218, [-1.3, -2.446], [-1.438, -3.35], [-2.282, -3.825])
    line(ink, 0.218, [-1.3, -2.446], [-1.117, -3.556], [-0.558, -4.085])
    c.restore()
  }
  function ladder(x: number, z: number, length: number, gap: number) {
    for (let v = z; v <= z + length; v += gap) line('#bd696e', 0.128, [x - 1.425, v], [x + 1.425, v])
  }
  return {
    c,
    ink,
    rim,
    cream,
    river,
    gold,
    berry,
    foam,
    rect,
    dot,
    line,
    polygon,
    pine,
    flower,
    lodge,
    ring,
    star,
    trail,
    bridge,
    rail,
    wheel,
    clock,
    lantern,
    book,
    tower,
    crystal,
    whale,
    ladder,
  }
}
