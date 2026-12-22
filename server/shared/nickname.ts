// A login identifier stays private. Apply the same rules when provisioning
// an initial name and when a signed-in player changes it.
export function nicknameError(value: unknown): string | undefined {
  if (typeof value !== 'string' || !/^[\p{Script=Han}A-Za-z0-9]{1,12}$/u.test(value))
    return '昵称可用 1–12 个汉字、英文字母或数字。'
  if (/\d{5}/.test(value)) return '昵称不能包含连续 5 位及以上数字，请勿填写 QQ 号。'
}
