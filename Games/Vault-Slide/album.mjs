import { names, reasons } from './poses.mjs'
import { getPref, putPref } from './sound.mjs'
import { id2, stages } from './stages.mjs'
const $ = (id) => document.getElementById(id)
const key = 'vault.stamps.4'
const album = getPref(key, {})
export const recent = getPref('vault.recent.4', [])
export function roll(pose) {
  recent.push(pose.id)
  if (recent.length > 60) recent.shift()
  putPref('vault.recent.4', recent)
}
function stampText() {
  const value = Object.keys(album).length + ' / ' + names.length
  $('collected').textContent = value
  $('bookCount').textContent = value
}
stampText()
function pressedCanvas(src, side = 400) {
  const tile = document.createElement('canvas')
  tile.width = tile.height = side
  const g = tile.getContext('2d')
  // The source is a newly rendered square, head-on view of just the foam.
  g.drawImage(src, 0, 0, side, side)
  return tile
}
export function register(pose, src) {
  const fresh = !album[pose.id]
  const image = pressedCanvas(src, 244).toDataURL('image/webp', 0.82)
  album[pose.id] = { pose, image }
  stampText()
  return { fresh, saved: putPref(key, album) }
}
const clues = [
  '慢跑直撞',
  '小跑直撞',
  '高速直撞',
  '最後一刻滑行',
  '稍晚滑行',
  '提早起身',
  '換道撞牆',
  '連點冰面',
  '失重翻車',
]
export function openAlbum(play) {
  const items = $('sheets')
  items.replaceChildren()
  for (let i = 0; i < names.length; i++) {
    const item = album[i],
      el = document.createElement('button')
    el.className = 'sheet'
    if (item) {
      const im = new Image()
      im.src = item.image
      im.alt = ''
      el.append(im, document.createTextNode(item.pose.name))
      el.onclick = () => {
        $('album').close()
        play(item.pose)
      }
    } else {
      const blank = document.createElement('div')
      blank.className = 'blank'
      blank.textContent = '?'
      el.append(blank, document.createTextNode(clues[Math.floor(i / 4)]))
      el.disabled = true
    }
    const num = document.createElement('i')
    num.textContent = id2(i + 1)
    el.append(num)
    items.append(el)
  }
  $('album').showModal()
  items.parentElement.scrollTop = 0
}
export function savePhoto(pose, src, action) {
  const canvas = document.createElement('canvas')
  canvas.width = 1800
  canvas.height = 1210
  const g = canvas.getContext('2d')
  const { hit } = pose,
    stage = stages[hit.level - 1]
  const gradient = g.createLinearGradient(0, 0, 1800, 1210)
  gradient.addColorStop(0, '#253d93')
  gradient.addColorStop(0.6, '#121a4c')
  gradient.addColorStop(1, '#070b23')
  g.fillStyle = gradient
  g.fillRect(0, 0, 1800, 1210)
  for (let x = 0; x < 1800; x += 15)
    for (let y = 0; y < 1210; y += 15) {
      g.fillStyle = '#a9cff626'
      g.beginPath()
      g.arc(x, y, 1 + Math.max(0, 2 - y * 0.01), 0, Math.PI * 2)
      g.fill()
    }
  function text(msg, x, y, font, fill, align = 'left', maxWidth = 1700) {
    g.font = font
    g.fillStyle = fill
    g.textAlign = align
    g.fillText(msg, x, y, maxWidth)
  }
  const family = ' "Noto Sans TC","Microsoft JhengHei",sans-serif'
  text('VAULT SLIDE!', 60, 99, 'italic 76px Anton', '#ceff43')
  text('金庫大逃脫　/　撞痕圖鑑　#' + id2(pose.id + 1), 1740, 92, '900 42px' + family, '#fff', 'right')
  function panel(bitmap, x, angle, caption) {
    g.save()
    g.translate(x, 543)
    g.rotate(angle)
    g.fillStyle = '#070d2b'
    g.beginPath()
    g.roundRect(-392, -381, 796, 796, 16)
    g.fill()
    g.fillStyle = '#fff9e0'
    g.beginPath()
    g.roundRect(-398, -398, 796, 796, 16)
    g.fill()
    g.drawImage(bitmap, -381, -381, 762, 762)
    g.fillStyle = '#10132c'
    g.fillRect(-323, -399, 222, 63)
    text(caption, -212, -354, '900 37px' + family, '#fffae9', 'center')
    g.restore()
  }
  panel(action, 475, -0.025, '撞擊瞬間')
  panel(src, 1325, 0.025, '泡棉凹痕')
  g.fillStyle = '#ffda43'
  g.beginPath()
  g.moveTo(820, 510)
  g.lineTo(910, 510)
  g.lineTo(910, 465)
  g.lineTo(988, 544)
  g.lineTo(910, 623)
  g.lineTo(910, 578)
  g.lineTo(820, 578)
  g.closePath()
  g.strokeStyle = '#090d30'
  g.lineWidth = 14
  g.stroke()
  g.fill()
  text(pose.name, 64, 1060, 'italic 1000 94px' + family, '#cdff48', 'left', 812)
  text(pose.line, 73, 1142, '800 45px' + family, '#fff', 'left', 780)
  text(stage.name + '  /  ' + reasons[hit.why], 1724, 1058, '800 45px' + family, '#fff', 'right', 670)
  text(
    (hit.entry !== null ? '距門 ' + hit.entry.toFixed(2) + ' m 起滑　/　' : '') +
      '凹陷 ' +
      pose.depth.toFixed(1) +
      ' cm',
    1510,
    1139,
    '900 36px' + family,
    '#c4d7ff',
    'right',
    592
  )
  text(hit.speed.toFixed(1) + ' m/s', 1724, 1141, 'italic 58px Anton', '#ffdf69', 'right', 172)
  const img = $('photoImg'),
    link = $('saveFile')
  const dialog = $('photoWindow')
  dialog.showModal()
  link.download = 'VaultSlide-' + id2(pose.id + 1) + '-' + pose.name + '.png'
  const token = Symbol()
  dialog.photoID = token
  canvas.toBlob((file) => {
    if (!dialog.open || dialog.photoID !== token) return
    img.src = file ? URL.createObjectURL(file) : canvas.toDataURL('image/png')
    link.href = img.src
  }, 'image/png')
}
