use super::*;
use rand::{SeedableRng, rngs::StdRng};
use score::{Context, Kind, Meld, Tile, score, waits};
fn tiles(s: &str) -> Vec<Tile> {
    let mut ts = vec![];
    let mut ns = vec![];
    for b in s.bytes() {
        if b.is_ascii_digit() {
            ns.push(b - b'0');
            continue;
        }
        let k = match b {
            b'm' => 0,
            b'p' => 9,
            b's' => 18,
            b'z' => 27,
            _ => panic!("bad suit"),
        };
        for d in ns.drain(..) {
            ts.push(if d == 0 { 34 + k / 9 } else { k + d - 1 })
        }
    }
    assert!(ns.is_empty());
    ts
}
fn context() -> Context<'static> {
    Context {
        wind: 28,
        round: 27,
        ..Default::default()
    }
}
#[test]
fn highest_interpretation_and_correct_fu() {
    let hand = tiles("123456m234p67s55p");
    assert_eq!(waits(&hand, &[]), vec![22, 25]);
    let normal = score(&hand, &[], 25, context()).unwrap();
    assert_eq!((normal.fu, normal.han, normal.base), (30, 1, 240));
    let self_draw = score(
        &hand,
        &[],
        22,
        Context {
            tsumo: true,
            ..context()
        },
    )
    .unwrap();
    assert_eq!((self_draw.fu, self_draw.han), (20, 2));
    let twice = score(&tiles("112233m445566p7s"), &[], 24, context()).unwrap();
    assert!(twice.yaku.contains(&("二杯口", 3)));
    assert!(!twice.yaku.contains(&("七对子", 2)));
    let seven = score(&tiles("1133m2244p5588s7z"), &[], 33, context()).unwrap();
    assert_eq!((seven.han, seven.fu), (2, 25));
}
#[test]
fn real_yaku_required_even_with_bonus() {
    let meld = Meld {
        kind: Kind::Chi,
        tiles: tiles("123m"),
        from: 3,
        called: 0,
    };
    let h = tiles("456p678s3346m");
    let cx = Context {
        dora: &[3, 4],
        ..context()
    };
    assert!(score(&h, std::slice::from_ref(&meld), 4, cx).is_none());
    let ron = score(&h, &[meld], 4, Context { last: true, ..cx }).unwrap();
    assert!(ron.yaku.contains(&("河底捞鱼", 1)));
    let bonus = score(
        &tiles("123456m234p67s50p"),
        &[],
        25,
        Context {
            dora: &[12],
            ura: &[8],
            riichi: 2,
            ippatsu: true,
            ..context()
        },
    )
    .unwrap();
    assert_eq!(bonus.han, 8);
    assert_eq!(bonus.base, 4000);
}
#[test]
fn special_waits_yakuman_and_locked_kan() {
    let orphan = tiles("19m19p19s1234567z");
    assert_eq!(waits(&orphan, &[]), score::ORPHANS);
    assert_eq!(score(&orphan, &[], 27, context()).unwrap().yakuman, 2);
    assert_eq!(
        score(&tiles("1112345678999p"), &[], 13, context())
            .unwrap()
            .yakuman,
        2
    );
    let four = score(&tiles("111222m444p555s1z"), &[], 27, context()).unwrap();
    assert_eq!(four.yakuman, 2);
    let ron = score(&tiles("111222m444p55s11z"), &[], 22, context()).unwrap();
    assert_eq!(ron.yakuman, 0);
    assert!(ron.yaku.contains(&("三暗刻", 2)));
    assert!(score::locked_kan(&tiles("111m234678p77s89s"), &[], 0));
    assert!(!score::locked_kan(&tiles("111222333m4455p"), &[], 0));
}
#[test]
fn repeated_hands_conserve_points_and_never_deadlock() {
    let mut rng = StdRng::seed_from_u64(2027);
    let mut b = Bank::new(0);
    assert_eq!(b.points, [50_000; 4]);
    for _ in 0..16 {
        let mut h = Hand::deal(b, 0, &mut rng);
        for i in 1..220 {
            if h.result.is_some() {
                break;
            }
            assert!(h.tick(i * 1000, [true; 4]));
        }
        assert!(h.result.is_some());
        b = h.bank;
        assert_eq!(b.points.iter().sum::<i32>() + b.sticks * 1000, 200_000);
    }
}

#[test]
fn first_draw_does_not_upgrade_a_non_dealer_wait() {
    for (before, win, normal, extra) in [
        ("111222m444p55s11z", 22, "四暗刻", "四暗刻单骑"),
        ("119m19p19s123456z", 33, "国士无双", "国士无双十三面"),
        ("1112344567899m", 8, "九莲宝灯", "纯正九莲宝灯"),
    ] {
        for wind in [27, 28, 29, 30] {
            let s = score(
                &tiles(before),
                &[],
                win,
                Context {
                    wind,
                    first: true,
                    tsumo: true,
                    ..context()
                },
            )
            .unwrap();
            assert!(
                s.yaku
                    .contains(&(if wind == 27 { "天和" } else { "地和" }, 1))
            );
            assert!(
                s.yaku
                    .contains(&if wind == 27 { (extra, 2) } else { (normal, 1) }),
                "{before} {wind} {s:?}"
            );
        }
    }
    for (before, t, extra) in [
        ("111222m444p555s1z", 27, "四暗刻单骑"),
        ("19m19p19s1234567z", 33, "国士无双十三面"),
        ("1112345678999m", 4, "纯正九莲宝灯"),
    ] {
        let s = score(
            &tiles(before),
            &[],
            t,
            Context {
                first: true,
                tsumo: true,
                ..context()
            },
        )
        .unwrap();
        assert!(s.yaku.contains(&(extra, 2)));
    }
}
