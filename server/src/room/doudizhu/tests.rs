use super::*;
use rand::{SeedableRng, rngs::StdRng};

fn cards(s: &str) -> Vec<Card> {
    let mut used = [0u8; 15];
    s.bytes()
        .map(|c| {
            let r = b"3456789TJQKA2BR".iter().position(|&v| v == c).unwrap();
            let id = if r < 13 {
                4 * r as u8 + used[r]
            } else {
                r as u8 + 39
            };
            used[r] += 1;
            id
        })
        .collect()
}
fn shape(s: &str) -> Shape {
    identify(&cards(s)).unwrap()
}
fn new() -> Hand {
    Hand::deal([0; 3], 0, &mut StdRng::seed_from_u64(2027))
}

#[test]
fn same_fixtures_as_browser_cover_all_patterns() {
    let fixtures: Vec<(String, Option<String>)> =
        serde_json::from_str(include_str!("fixtures.json")).unwrap();
    for (s, expected) in fixtures {
        let ids = cards(&s);
        let actual = identify(&ids);
        assert_eq!(
            json!(actual.map(|v| v.kind)),
            json!(expected),
            "pattern {s}"
        );
        if actual.is_some() {
            let tips = suggestions(&ids, None);
            assert_eq!(tips[0].len(), ids.len(), "one play {s}");
        }
    }
    assert!(identify(&[0, 0]).is_none());
    assert!(identify(&[54]).is_none());
    assert!(identify(&[255]).is_none());
}

#[test]
fn compare_core_not_kickers_or_suit() {
    assert!(shape("4445").beats(shape("333R")));
    assert!(shape("44455567").beats(shape("333444AA")));
    assert!(!shape("4445556677").beats(shape("33344456")));
    assert!(!shape("456789").beats(shape("34567")));
    assert!(shape("2222").beats(shape("AAAA")));
    assert!(shape("3333").beats(shape("R")));
    assert!(shape("BR").beats(shape("2222")));
    assert!(!shape("2222").beats(shape("BR")));
    assert!(!shape("222234").beats(shape("2222")));
    assert!(shape("R").beats(shape("B")));
    assert!(!identify(&[3]).unwrap().beats(identify(&[0]).unwrap()));
}

#[test]
fn hidden_bottom_then_high_bid_wins() {
    let mut h = new();
    let first = h.first;
    let second = (first + 1) % 3;
    let third = (first + 2) % 3;
    let mut deck = vec![];
    for i in 0..3 {
        let v = h.view(i);
        assert_eq!(v["counts"], json!([17, 17, 17]));
        assert!(v["bottom"].is_null() && v["landlord"].is_null());
        assert_eq!(v["cards"], json!(h.hands[i]));
        assert_eq!(v["tips"], json!([]));
        assert!(v.get("hands").is_none());
        deck.extend(h.hands[i].clone());
    }
    deck.extend(h.bottom);
    deck.sort_unstable();
    assert_eq!(deck, (0..54).collect::<Vec<_>>());
    assert!(!h.bid(second, 3, 1));
    assert!(!h.bid(first, 4, 1));
    assert!(h.bid(first, 1, 1));
    assert!(!h.bid(second, 1, 2));
    assert!(h.bid(second, 2, 2));
    assert!(h.bid(third, 0, 3));
    assert_eq!(h.landlord, Some(second));
    assert_eq!(h.turn, second);
    assert_eq!(h.hands[second].len(), 20);
    assert_eq!(h.view(third)["bottom"], json!(h.bottom));
    assert!(h.bottom.iter().all(|c| h.hands[second].contains(c)));
    assert_eq!(h.view(third)["tips"], json!([]));
    assert!(!h.tips.is_empty());
    assert!(!h.bid(second, 3, 4));
}

#[test]
fn all_pass_redeals_are_bounded_and_keep_old_actions_stale() {
    let mut h = new();
    let first = h.turn;
    for i in 0..9 {
        let s = h.step;
        assert!(h.bid(h.turn, 0, i));
        assert!(h.step > s);
        if i == 2 {
            assert_eq!(h.turn, (first + 1) % 3);
            assert_eq!(h.deals, 2)
        }
    }
    assert_eq!(h.deals, 3);
    assert_eq!(h.base, 1);
    assert_eq!(h.landlord, Some((first + 2) % 3));
}

#[test]
fn cannot_pass_on_lead_or_play_others_cards() {
    let mut h = new();
    let a = h.turn;
    let b = (a + 1) % 3;
    let c = (a + 2) % 3;
    let own = h.hands[a][0];
    assert!(!h.play(a, vec![own], 2));
    assert!(h.bid(a, 3, 1));
    let hidden = h.hands[c][0];
    let before = h.view(a);
    assert!(!h.pass(a, 2));
    assert!(!h.play(a, vec![own, own], 2));
    assert!(!h.play(a, vec![hidden], 2));
    assert!(!h.play(b, vec![h.hands[b][0]], 2));
    assert_eq!(h.view(a), before);
    assert!(h.play(a, vec![own], 2));
    assert!(h.pass(b, 3));
    assert!(h.pass(c, 4));
    assert_eq!(h.current(), None);
    assert_eq!(h.turn, a);
    assert_eq!(h.history.len(), 3);
    assert!(!h.pass(a, 5));
}

#[test]
fn double_bomb_rocket_and_spring_are_zero_sum() {
    let mut h = new();
    h.first = 0;
    h.turn = 0;
    assert!(h.bid(0, 3, 0));
    h.hands = [cards("3333BR"), cards("45"), cards("6789")];
    assert!(h.play(0, cards("3333"), 1));
    assert!(h.pass(1, 2));
    assert!(h.pass(2, 3));
    assert!(h.play(0, cards("BR"), 4));
    let r = h.result.as_ref().unwrap();
    assert_eq!(r["spring"], "春天");
    assert_eq!(r["multiple"], 8);
    assert_eq!(h.points, [48, -24, -24]);
    assert!(!h.tick(40000, [true; 3]));
    assert!(!h.play(1, cards("4"), 40000));
    assert!(!h.pass(1, 40000));
}
#[test]
fn either_farmer_wins_for_both_without_taking_teammates_lead() {
    let mut h = new();
    h.turn = 0;
    assert!(h.bid(0, 2, 0));
    assert!(h.bid(1, 0, 0));
    assert!(h.bid(2, 0, 0));
    h.hands = [cards("39"), cards("45"), cards("67")];
    assert!(h.play(0, cards("3"), 1));
    assert!(h.play(1, cards("4"), 2));
    assert!(h.tick(1200, [false, false, true]));
    assert!(h.history.last().unwrap().cards.is_empty());
    assert!(h.pass(0, 1202));
    assert!(h.play(1, cards("5"), 1203));
    assert_eq!(h.result.as_ref().unwrap()["spring"], "反春天");
    assert_eq!(h.points, [-8, 4, 4]);
}

#[test]
fn reserve_bombs_guarantee_finish_and_bid_from_own_cards() {
    use crate::room::Difficulty::*;
    assert_eq!(strategy::bid(&cards("345667899TTJQQKKA"), 0, Normal), 0);
    assert_eq!(strategy::bid(&cards("3333456AAKK2222BR"), 0, Normal), 3);
    assert_eq!(strategy::bid(&cards("33445567789AJK22R"), 2, Normal), 0);
    let moves = suggestions(&cards("445667777BR"), Some(shape("3")));
    assert_eq!(identify(&moves[0]), Some(shape("5")));
    assert_eq!(identify(moves.last().unwrap()), Some(shape("BR")));
    let hand = cards("4444");
    assert_eq!(suggestions(&hand, Some(shape("3")))[0], hand);
    let mut info = strategy::Public {
        seat: 1,
        landlord: 0,
        lead: Some(2),
        counts: [5, 5, 3],
        target: Some(shape("3")),
        played: [0; 15],
    };
    let hand = cards("56789");
    let tips = suggestions(&hand, info.target);
    assert_eq!(info.pick(&hand, &tips, Normal), None);
    info.lead = Some(0);
    let end = cards("777");
    assert_eq!(
        info.pick(&end, &suggestions(&end, Some(shape("444"))), Hard),
        Some(0)
    );
    let mut h = new();
    let i = h.turn;
    h.hands[i] = cards("3333456AAKK2222BR");
    assert!(h.play_tick(AUTO_MS, [true; 3], Hard));
    assert_eq!(h.base, 3);
    assert_eq!(h.landlord, Some(i));
}
#[test]
fn record_counts_come_only_from_public_plays() {
    let mut h = new();
    let i = h.turn;
    assert_eq!(h.view(i)["out"], json!(vec![0u8; 15]));
    assert!(h.bid(i, 3, 1));
    let c = h.hands[i][0];
    assert!(h.play(i, vec![c], 10));
    let out = h.exposed();
    assert_eq!(out[rank(c)], 1);
    assert_eq!(out.iter().sum::<u8>(), 1);
    assert_eq!(h.gallery()["out"], json!(out));
    assert_eq!(h.view((i + 1) % 3)["out"], json!(out));
}

#[test]
fn advice_is_legal_and_finds_a_response_when_one_exists() {
    let targets = [
        "3",
        "AA",
        "JJJ",
        "333A",
        "66677",
        "34567",
        "334455",
        "333444",
        "33344456",
        "3334445566",
        "333345",
        "33334455",
        "3333",
        "BR",
    ];
    let mut rng = StdRng::seed_from_u64(1907);
    for _ in 0..16 {
        let mut hand: Vec<Card> = (0..54).collect();
        hand.shuffle(&mut rng);
        hand.truncate(12);
        let all: Vec<_> = (1..(1 << hand.len()))
            .filter_map(|mask| {
                let group: Vec<_> = hand
                    .iter()
                    .enumerate()
                    .filter(|(i, _)| mask & (1 << i) != 0)
                    .map(|(_, c)| *c)
                    .collect();
                identify(&group)
            })
            .collect();
        for name in targets {
            let prev = shape(name);
            let list = suggestions(&hand, Some(prev));
            assert_eq!(
                !list.is_empty(),
                all.iter().any(|v| v.beats(prev)),
                "target {name}"
            );
            for v in list {
                assert!(identify(&v).unwrap().beats(prev));
                assert!(v.iter().all(|c| hand.contains(c)));
            }
        }
    }
}
#[test]
fn repeated_autoplay_terminates_preserving_every_card_and_point() {
    let mut rng = StdRng::seed_from_u64(2027);
    for r in 0..64 {
        let mut h = Hand::deal([12, -9, -3], 0, &mut rng);
        assert!(!h.tick(1099, [true; 3]));
        if r % 2 == 1 {
            assert!(h.bid(h.turn, 3, 1));
        }
        for step in 1..175 {
            if h.result.is_some() {
                break;
            }
            assert!(h.tick(step * 22000, [r % 3 == 0; 3]));
            if h.landlord.is_some() {
                let mut all: Vec<_> = h
                    .hands
                    .iter()
                    .flatten()
                    .copied()
                    .chain(h.history.iter().flat_map(|mv| mv.cards.iter().copied()))
                    .collect();
                all.sort_unstable();
                assert_eq!(all, (0..54).collect::<Vec<_>>());
            }
        }
        assert!(h.result.is_some());
        assert_eq!(h.hands.iter().filter(|hand| hand.is_empty()).count(), 1);
        assert_eq!(h.points.iter().sum::<i32>(), 0);
    }
}
