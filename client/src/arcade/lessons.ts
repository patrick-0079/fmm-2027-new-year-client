import type { GameId } from '../games/catalog.ts'
import { keyName, hints } from '../../../src/bindings.ts'
import { escape } from '../tables/panels.ts'
import { tiles } from '../mahjong/tiles.ts'
import { card } from '../doudizhu/cards.ts'
import { sigil, dice, family } from '../property/art.ts'
import { preview } from '../snow/picker.ts'

export type Lesson = [title: string, text: string, tip: string, art: string]
export function key(code: string, game: GameId) {
  return escape(keyName(code, game === 'snow' ? 'fight' : game))
}
const hero = '<div class="wb-hero"></div>'
const sample = (html: string, caption: string) =>
  `<figure><div>${html}</div><figcaption>${caption}</figcaption></figure>`
const poker = (ids: number[]) => ids.map((id) => card(id)).join('')
const token = (id: number) => `<span class="wb-token" style="--card:${family(id)}">${sigil(id)}</span>`
export function lessons(id: GameId, touch: boolean): Lesson[] {
  const k = (s: string) => key(s, id)
  const scores = touch ? '点计分按钮' : '按住 ' + k('Tab') + ' '
  switch (id) {
    case 'mahjong':
      return [
        [
          '凑一副能和的牌',
          '真人确认后发牌，可由机器人补齐四座。摸一张、打一张，通常要凑齐四组顺子或刻子，再留一对作将。',
          '七对子和国士无双也可以和。',
          hero,
        ],
        [
          '先找一个役',
          '尽量保留顺子和对子。门清听牌可以立直，吃碰后也能靠白、发、中等役牌和牌。',
          '宝牌能加番，但单靠宝牌不能和。',
          sample(tiles([0, 1, 2]) + '<i></i>' + tiles([33, 33, 33]), '一二三万是顺子 · 三张中是役牌'),
        ],
        [
          '先看听牌，再出牌',
          (touch ? '点一下手牌预览，再点同一张打出。' : '把鼠标移到要打的牌上，单击打出。') +
            '可听时会逐张显示可荣和、仅自摸或当前无役。',
          '未见数含对手的暗牌，不保证还能摸到。',
          sample(tiles([3, 4]) + '<em>→</em>' + tiles([2, 5]), '四五万两面听 · 三万或六万'),
        ],
        [
          '看准振听，别错过和牌',
          '自己曾打过任一张所听的牌，会让整组等待都不能荣和。放过荣和时也要留意同巡振听。',
          scores + '看持点，点问号查役种。',
          sample(tiles([2, 5]) + '<em>＋</em>' + tiles([4, 4]), '振听仍可自摸 · 留意牌河中的红框'),
        ],
      ]
    case 'doudizhu':
      return [
        [
          '三个人，两方较量',
          '每人先拿 17 张，轮流叫分。地主拿走 3 张底牌、先出牌，另外两人组成农民搭档。',
          '地主独自出完，或任意一位农民出完，所属阵营获胜。',
          hero,
        ],
        [
          '选牌，跟上上一手',
          '点选或拖过想出的牌，再点出牌。跟牌时牌型、张数必须相同，主牌要更大，花色不比大小。',
          '连续两人不出，由上一手出牌者重新领出。',
          sample(poker([12, 13]) + '<em>＜</em>' + poker([16, 17]), '对 7 可以压过对 6'),
        ],
        [
          '顺子里没有 2 和王',
          '顺子至少 5 张，连对至少 3 对，飞机至少两组连续三张。飞机可带等量单牌或对子。',
          '点提示可轮换合法组合，' + (touch ? '点空白处' : '右键或点空白处') + '清空选择。',
          sample(poker([0, 5, 10, 15, 16]), '3、4、5、6、7 · 五张顺子'),
        ],
        [
          '留好炸弹和王炸',
          '四张同点或两张王能压过普通牌型，每出一次翻倍。四带二按普通牌型比较。',
          '记牌器只显示两家合计余牌。' + scores + '看出牌记录。',
          sample(poker([52, 53]), '两张王一起出 · 王炸最大'),
        ],
      ]
    case 'snow':
      return [
        [
          '先和糯米雪人练一局',
          '可以独自上场或邀一位朋友。先击倒雪人就赢，60 秒到时比较雪人与真人平均剩余生命。',
          '单挑、乱斗和团队赛也在这里开房。',
          hero,
        ],
        [
          '跑起来，瞄准前方',
          touch
            ? '左手推摇杆移动，推到底快跑。右手拖动画面瞄准，点雪球按钮或轻点场地投掷，移动时也能出手。'
            : '按 ' +
              escape(hints('WASD', 'fight')) +
              ' 移动，按住 ' +
              k('ShiftLeft') +
              ' 快跑。用鼠标瞄准，左键或 ' +
              k('KeyQ') +
              ' 投掷，移动时也能出手。',
          '雪球有飞行时间，瞄向对手前方。' +
            (touch ? '点相机按钮切换视角。' : '按 ' + k('Backquote') + ' 释放或锁定鼠标。'),
          sample(preview(0, true), '红蓝圆点是出生位置，浅色方块是掩体'),
        ],
        [
          '躲开雪球，抢占高台',
          touch
            ? '点向上箭头跳跃，点潜行按钮蹲下，再点一次站起。跳跃和潜行能改变受击位置，但不能保证躲开。'
            : '按 ' +
              k('Space') +
              ' 跳起，按住 ' +
              k('ControlLeft') +
              ' 或按 ' +
              k('KeyC') +
              ' 潜行。两者会改变受击位置，但都不能保证躲开。',
          '沿台阶登高，利用墙角挡球，注意侧面来球。',
          sample(preview(3, true), '金色区域是高台 · 掩体也会挡住自己的雪球'),
        ],
        [
          '留意护盾与补给',
          '每次有效命中扣 1 颗心。受到伤害后有 1 秒护盾，蓝色提示表示雪球被挡下。每 1.5 秒补一球，最多 3 球。',
          '乱斗和团队赛倒下 3 秒后回场，带 1.5 秒护盾。' +
            (touch ? '点花环查看战绩。' : '按住 ' + k('Tab') + ' 看战绩。'),
          sample(
            '<div class="wb-life">♥ ♥ ♥ ♥ <del>♥</del></div>',
            '基础生命 5 颗心 · 少一人的队伍多 1 颗心'
          ),
        ],
      ]
    case 'property':
      return [
        [
          '在小镇经营一条街',
          '2 到 6 人，轮流沿棋盘走。买下无人地块，收取对手的租金。其他对手都破产，或时间结束时资产最多就能赢。',
          '金币和地产只在本局有效。',
          hero,
        ],
        [
          '掷骰，选路，经过钟楼',
          '每回合 20 秒。' +
            (touch ? '点骰子' : '按 ' + k('Space') + ' ') +
            '掷骰，岔路口可查看落点、租金和路障。经过钟楼得到 1,500，再领存款的 4% 利息。',
          touch
            ? '单指拖动平移，双指捏合缩放或扭转棋盘。点定位按钮回到自己。'
            : '滚轮缩放，左拖平移，右拖旋转，按 ' + k('Home') + ' 回自己。',
          sample(dice(4) + '<em>→</em>' + token(0), '普通骰子走 1～6 格 · 遥控骰子可指定点数'),
        ],
        [
          '用卡要看时机',
          '掷骰前可主动用一张卡。点卡片查看说明和可选目标。防御卡在事件发生时响应，可以在' +
            (touch ? '棋局设置' : ' ' + k('KeyO') + ' ') +
            '里改成手动。',
          '路障用护盾挡，直接攻击可以反弹。休息或沉默前可用月光铃。',
          sample(token(15) + token(16) + token(19), '护盾　·　反弹　·　月光铃'),
        ],
        [
          '有地也要留现金',
          '回到自己的地块可升级。同街地产全归自己且未抵押，租金增加 25%。遇到高额扣款，系统会先用存款，再抵押和变卖。',
          (touch ? '点资产排行' : scores) + '看资产与账单。组队时队友免租，人数不同按开局人均资产比较。',
          sample(token(8) + '<em>＋</em>' + token(7), '建筑卡免费升一级 · 打折卡下次买地半价'),
        ],
      ]
  }
}
