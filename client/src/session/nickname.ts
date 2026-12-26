// Keep the code point ranges and character count in sync with the server's
// catalog::valid_name. Script=Han also includes unsupported marks like 々.
const allowed = /^[A-Za-z0-9\u3400-\u4dbf\u4e00-\u9fff\u{20000}-\u{2ee5f}\u{30000}-\u{323af}]+$/u

export function nicknameError(name: string) {
  if (!name) return '请输入昵称。'
  if ([...name].length > 12) return '昵称最多 12 个字，请缩短后重试。'
  if (!allowed.test(name)) return '昵称含有不支持的字符，请使用汉字、英文字母或数字。'
  if (/\d{5}/.test(name)) return '昵称不能含连续 5 位数字，请勿填写 QQ 号。'
  return ''
}
