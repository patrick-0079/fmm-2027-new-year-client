use super::*;
use rand::{SeedableRng, rngs::StdRng};

// Construct private states directly in the test module. The deployed wire
// never accepts a seed, a tile, a winner, or a change to the wall.
fn round() -> Hand {
    round_with_bank(Bank::new(0))
}
fn round_with_bank(bank: Bank) -> Hand {
    let mut h = Hand::deal(bank, 0, &mut StdRng::seed_from_u64(2028));
    h.players = Default::default();
    h
}
fn with_carried_sticks() -> Hand {
    round_with_bank(Bank {
        points: [49_000, 49_000, 50_000, 50_000],
        sticks: 2,
        ..Bank::new(0)
    })
}
fn set(h: &mut Hand, i: usize, tiles: &[Tile]) {
    let p = &mut h.players[i];
    p.tiles = tiles.to_vec();
    p.update()
}
fn respond(h: &mut Hand, i: usize, a: Choice) {
    let index = h.options[i].iter().position(|c| *c == a).unwrap();
    assert!(h.choose(i, h.step, index, h.since + 30));
}
fn offer(h: &mut Hand, t: Tile) {
    h.players[h.turn].river.push(Drop {
        tile: t,
        ..Default::default()
    });
    h.offer(
        Offer {
            source: Source::River,
            tile: t,
            declare: 0,
        },
        0,
    )
}
#[test]
fn pon_beats_an_earlier_chi_and_can_keep_a_red_five() {
    let mut h = round();
    set(
        &mut h,
        1,
        &[2, 3, 6, 10, 10, 13, 14, 16, 17, 20, 25, 26, 28],
    );
    set(&mut h, 2, &[4, 4, 34, 6, 7, 8, 9, 10, 11, 12, 13, 17, 23]);
    offer(&mut h, 4);
    respond(&mut h, 1, Chi { tiles: vec![2, 3] });
    assert_eq!(h.turn, 0);
    assert!(h.options[2].contains(&Pon { tiles: vec![4, 34] }));
    assert!(h.options[2].contains(&Kan {
        tiles: vec![4, 4, 34]
    }));
    respond(&mut h, 2, Pon { tiles: vec![4, 4] });
    assert_eq!(h.turn, 2);
    assert!(h.players[0].river[0].taken);
    assert!(h.players[2].tiles.contains(&34));
    assert!(
        !h.options[2]
            .iter()
            .any(|a| matches!(a, Discard { tile: 34, .. }))
    );
    assert!(
        h.options[2]
            .iter()
            .any(|a| matches!(a, Discard { tile: 23, .. }))
    )
}
#[test]
fn chi_only_from_previous_seat_and_no_swap() {
    let mut h = round();
    for i in [1, 2, 3] {
        set(&mut h, i, &[2, 3, 4, 5, 7, 8, 16, 17, 19, 20, 22, 25, 33])
    }
    offer(&mut h, 1);
    assert!(h.options[2].is_empty() && h.options[3].is_empty());
    respond(&mut h, 1, Chi { tiles: vec![2, 3] });
    assert!(
        !h.options[1]
            .iter()
            .any(|c| matches!(c, Discard { tile: 4, .. }))
    );
    assert!(
        h.options[1]
            .iter()
            .any(|c| matches!(c, Discard { tile: 5, .. }))
    )
}
#[test]
fn double_ron_uses_seat_order_and_only_one_deposit_pool() {
    let mut h = with_carried_sticks();
    set(&mut h, 1, &[0, 1, 2, 3, 4, 5, 9, 10, 11, 23, 24, 13, 13]);
    set(&mut h, 3, &[0, 1, 2, 3, 4, 5, 9, 10, 11, 23, 24, 14, 14]);
    h.bank.honba = 1;
    offer(&mut h, 25);
    respond(&mut h, 3, Ron);
    assert!(h.result.is_none());
    respond(&mut h, 1, Ron);
    let report = h.result.unwrap();
    assert_eq!(report["wins"][0]["seat"], 1);
    assert_eq!(report["wins"][0]["award"], 2000);
    assert_eq!(report["wins"][1]["award"], 0);
    let first = report["wins"][0]["points"].as_i64().unwrap();
    let second = report["wins"][1]["points"].as_i64().unwrap();
    assert_eq!(
        report["delta"],
        json!([-(first + second), first + 2000, 0, second])
    );
    assert_eq!(h.bank.points.iter().sum::<i32>(), 200_000);
    assert_eq!(h.bank.sticks, 0);
    assert_eq!(h.bank.dealer, 1)
}
#[test]
fn discarded_wait_and_passed_riichi_wait_forbid_ron() {
    let mut h = round();
    set(&mut h, 2, &[0, 1, 2, 3, 4, 5, 9, 10, 11, 23, 24, 13, 13]);
    h.players[2].river.push(Drop {
        tile: 22,
        taken: true,
        side: false,
    });
    offer(&mut h, 25);
    assert!(!h.options[2].contains(&Ron));
    h.players[2].river.clear();
    h.turn = 0;
    h.players[2].riichi = 1;
    offer(&mut h, 25);
    respond(&mut h, 2, Pass);
    assert!(h.players[2].furiten());
    h.draw_tile(2, false, 100);
    assert!(h.players[2].furiten());
    h.players[2].tiles.pop();
    h.players[2].riichi = 0;
    h.draw_tile(2, false, 200);
    assert!(!h.players[2].furiten())
}
#[test]
fn riichi_payment_waits_until_the_declaration_tile_is_safe() {
    let mut h = round();
    set(&mut h, 1, &[0, 1, 2, 3, 4, 5, 9, 10, 11, 23, 24, 13, 13]);
    h.offer(
        Offer {
            tile: 25,
            source: Source::River,
            declare: 1,
        },
        0,
    );
    respond(&mut h, 1, Ron);
    assert_eq!(h.bank.sticks, 0);
    assert_eq!(h.result.as_ref().unwrap()["deposits"][0], 0);
    assert_eq!(
        h.bank.points[0],
        50_000
            - h.result.as_ref().unwrap()["wins"][0]["points"]
                .as_i64()
                .unwrap() as i32
    );
    let mut h = round();
    h.offer(
        Offer {
            tile: 0,
            source: Source::River,
            declare: 2,
        },
        0,
    );
    assert_eq!(h.bank.sticks, 1);
    assert_eq!(h.bank.points[0], 49_000);
    assert_eq!(h.players[0].riichi, 2)
}

#[test]
fn riichi_requires_enough_points_for_one_stick() {
    for points in [-39_000, 0, 900, 1000] {
        let mut bank = Bank::new(0);
        bank.points[1] += bank.points[0] - points;
        bank.points[0] = points;
        let mut h = round_with_bank(bank);
        set(&mut h, 0, &[0, 1, 2, 3, 4, 5, 10, 11, 12, 13, 13, 23, 24]);
        h.draw = Some(32);
        h.players[0].tiles.push(32);
        h.turn_options(&[], 0);
        assert!(
            h.options[0]
                .iter()
                .any(|a| matches!(a, Discard { tile: 32, waits } if !waits.is_empty()))
        );
        if points < 1000 {
            assert!(!h.options[0].iter().any(|a| matches!(a, Riichi { .. })));
        } else {
            respond(&mut h, 0, Riichi { tile: 32 });
            assert_eq!(h.bank.points[0], 0);
            assert_eq!(h.bank.sticks, 1);
        }
    }
}

#[test]
fn negative_balance_carries_into_the_next_hand_and_can_recover() {
    let mut h = round();
    set(&mut h, 1, &score::ORPHANS);
    offer(&mut h, 27);
    respond(&mut h, 1, Ron);
    assert_eq!(h.result.unwrap()["delta"], json!([-64_000, 64_000, 0, 0]));
    assert_eq!(h.bank.points, [-14_000, 114_000, 50_000, 50_000]);

    let mut next = round_with_bank(h.bank);
    assert_eq!(next.turn, 1);
    assert_eq!(next.bank.points, h.bank.points);
    set(&mut next, 0, &score::ORPHANS);
    offer(&mut next, 27);
    respond(&mut next, 0, Ron);
    assert_eq!(
        next.result.unwrap()["delta"],
        json!([64_000, -64_000, 0, 0])
    );
    assert_eq!(next.bank.points, [50_000; 4]);
}

fn south_four(first: usize) -> Bank {
    let mut bank = Bank::new_hanchan(first);
    for _ in 0..7 {
        bank.rotate();
    }
    bank
}
fn final_report(h: &Hand, ranking: [usize; 4]) -> &Value {
    let report = h.result.as_ref().unwrap();
    assert!(h.bank.hanchan && h.bank.finished);
    assert_eq!(h.bank.round, 7);
    assert_eq!(report["round"], 7);
    assert_eq!(report["dealer"], h.bank.dealer);
    assert_eq!(report["honba"], h.bank.honba);
    assert_eq!(report["repeat"], false);
    assert_eq!(report["ranking"], json!(ranking));
    assert_eq!(report["carried"], 0);
    assert_eq!(h.bank.sticks, 0);
    assert_eq!(h.bank.points.iter().sum::<i32>(), 100_000);
    report
}

#[test]
fn legacy_bank_is_endless_and_rotates_into_west_with_sticks() {
    let old = json!({
        "points":[24_000,24_000,25_000,25_000],
        "round":7,"dealer":3,"honba":1,"sticks":2
    });
    let bytes = rmp_serde::to_vec_named(&old).unwrap();
    let bank: Bank = rmp_serde::from_slice(&bytes).unwrap();
    assert!(!bank.hanchan && !bank.finished);
    assert_eq!(bank.initial_points(), 25_000);
    let mut h = round_with_bank(bank);
    h.exhausted();
    let r = h.result.unwrap();
    assert_eq!((h.bank.round, h.bank.dealer, h.bank.honba), (8, 0, 2));
    assert_eq!(r["carried"], 2000);
    assert!(r.get("ranking").is_none() && r.get("finalSticks").is_none());
    assert!(!h.bank.finished);
}

#[test]
fn hanchan_negative_points_do_not_end_the_match_early() {
    let mut h = round_with_bank(Bank::new_hanchan(0));
    assert_eq!(h.bank.initial_points(), 25_000);
    assert_eq!(h.bank.points, [25_000; 4]);
    set(&mut h, 1, &score::ORPHANS);
    offer(&mut h, 27);
    respond(&mut h, 1, Ron);
    assert!(!h.bank.finished);
    assert!(h.result.unwrap().get("ranking").is_none());
    let next = round_with_bank(h.bank);
    assert_eq!(next.bank.round, 1);
    assert_eq!(next.bank.points, [-39_000, 89_000, 25_000, 25_000]);
}

#[test]
fn hanchan_repeats_before_south_four_but_not_after_a_final_dealer_win() {
    let mut bank = Bank::new_hanchan(2);
    for _ in 0..6 {
        bank.rotate();
    }
    let mut south_three = round_with_bank(bank);
    south_three.abort("九种九牌");
    assert_eq!(south_three.result.unwrap()["repeat"], true);
    assert_eq!((south_three.bank.round, south_three.bank.dealer), (6, 0));
    let mut repeat = round_with_bank(south_three.bank);
    repeat.exhausted();
    assert_eq!((repeat.bank.round, repeat.bank.dealer), (7, 1));
    assert!(!repeat.bank.finished);
    let mut h = round_with_bank(repeat.bank);
    h.turn = 0;
    set(&mut h, 1, &score::ORPHANS);
    offer(&mut h, 27);
    respond(&mut h, 1, Ron);
    let r = final_report(&h, [1, 2, 3, 0]);
    assert_eq!(r["honba"], 2);
    assert_eq!(r["delta"], json!([-96_600, 96_600, 0, 0]));
}

#[test]
fn hanchan_final_non_dealer_win_claims_sticks_only_once() {
    let mut h = round_with_bank(Bank {
        points: [24_000, 24_000, 25_000, 25_000],
        sticks: 2,
        ..south_four(1)
    });
    set(&mut h, 1, &score::ORPHANS);
    offer(&mut h, 27);
    respond(&mut h, 1, Ron);
    let r = final_report(&h, [1, 2, 3, 0]);
    assert_eq!(r["wins"][0]["award"], 2000);
    assert_eq!(r["delta"], json!([-64_000, 66_000, 0, 0]));
    assert!(r.get("finalSticks").is_none() && r.get("finalRecipient").is_none());
}

#[test]
fn hanchan_final_draw_ranks_after_tenpai_and_awards_the_remaining_sticks() {
    let mut h = round_with_bank(Bank {
        points: [24_000, 25_000, 24_000, 25_000],
        sticks: 2,
        ..south_four(1)
    });
    h.players[0].waits = vec![3];
    h.exhausted();
    let r = final_report(&h, [0, 1, 3, 2]);
    assert_eq!(r["reason"], "荒牌流局");
    assert_eq!(r["finalSticks"], 2);
    assert_eq!(r["finalRecipient"], 0);
    assert_eq!(r["delta"], json!([5000, -1000, -1000, -1000]));
    assert_eq!(h.bank.points, [29_000, 24_000, 23_000, 24_000]);
}

#[test]
fn hanchan_final_four_riichi_breaks_ties_from_the_initial_dealer() {
    let mut h = round_with_bank(south_four(2));
    assert_eq!(h.turn, 1);
    for i in [0, 2, 3] {
        h.players[i].riichi = 1;
        h.bank.points[i] -= 1000;
        h.bank.sticks += 1;
    }
    h.offer(
        Offer {
            tile: 15,
            source: Source::River,
            declare: 1,
        },
        100,
    );
    let r = final_report(&h, [2, 3, 0, 1]);
    assert_eq!(r["reason"], "四家立直");
    assert_eq!(r["finalSticks"], 4);
    assert_eq!(r["finalRecipient"], 2);
    assert_eq!(r["delta"], json!([-1000, -1000, 3000, -1000]));
    let bytes = rmp_serde::to_vec_named(&h).unwrap();
    let mut restored: Hand = rmp_serde::from_slice(&bytes).unwrap();
    assert!(!restored.tick(60_000, [true; 4]));
    assert!(!restored.choose(1, restored.step, 0, 60_000));
    assert_eq!(restored.bank.points, [24_000, 24_000, 28_000, 24_000]);
    assert_eq!(final_report(&restored, [2, 3, 0, 1]), r);
}

#[test]
fn closed_quad_and_a_robbed_added_quad() {
    let mut h = round();
    set(
        &mut h,
        0,
        &[4, 4, 4, 34, 6, 7, 8, 9, 10, 11, 12, 13, 17, 23],
    );
    h.draw = Some(23);
    h.turn_options(&[], 0);
    let wall = h.live.len();
    respond(&mut h, 0, Closed { tile: 4 });
    assert_eq!(h.players[0].tiles.len(), 11);
    assert!(h.players[0].closed());
    assert_eq!(h.kans, 1);
    assert!(h.rinshan);
    assert_eq!(h.dora().len(), 2);
    assert_eq!(h.live.len() + 1, wall);

    let mut h = round();
    h.players[0].melds.push(Meld {
        kind: Kind::Pon,
        tiles: vec![25; 3],
        from: 3,
        called: 25,
    });
    set(&mut h, 0, &[0, 1, 6, 8, 9, 10, 14, 15, 17, 20, 25]);
    set(&mut h, 2, &[0, 1, 2, 3, 4, 5, 9, 10, 11, 23, 24, 13, 13]);
    h.draw = Some(25);
    h.turn_options(&[], 0);
    respond(&mut h, 0, Added { tile: 25 });
    assert_eq!(h.players[0].melds[0].kind, Kind::Pon);
    respond(&mut h, 2, Ron);
    assert_eq!(h.kans, 0);
    assert!(
        h.result.unwrap()["wins"][0]["score"]["yaku"]
            .as_array()
            .unwrap()
            .iter()
            .any(|s| s[0] == "抢杠")
    )
}
#[test]
fn timeout_and_offline_play_need_no_client_clock() {
    let mut h = Hand::deal(Bank::new(2), 100, &mut StdRng::seed_from_u64(153));
    let step = h.step;
    let draw = h.draw.unwrap();
    assert!(!h.tick(100 + TURN_MS - 1, [false; 4]));
    assert!(h.tick(100 + TURN_MS, [false; 4]));
    assert!(h.step > step);
    assert_eq!(h.players[2].river[0].tile, draw);
    assert!(!h.choose(2, step, 0, 30000));
    let at = h.since;
    assert!(!h.tick(at + AUTO_MS - 1, [true; 4]));
    assert!(h.tick(at + AUTO_MS, [true; 4]));
}
#[test]
fn point_rounding_and_liability() {
    let mut h = round();
    let s = Score {
        base: 320,
        ..Default::default()
    };
    h.pay(1, &s, true, 1);
    assert_eq!(h.bank.points, [49_200, 51_800, 49_500, 49_500]);
    let mut h = round();
    h.pay(0, &s, true, 0);
    assert_eq!(h.bank.points, [52_100, 49_300, 49_300, 49_300]);
    let mut h = round();
    let s = Score {
        base: 16000,
        liable: Some((3, 1)),
        ..Default::default()
    };
    h.pay(1, &s, true, 0);
    assert_eq!(h.bank.points, [34_000, 114_000, 42_000, 10_000]);
    let mut h = round();
    h.pay(2, &s, false, 0);
    assert_eq!(h.bank.points, [2_000, 50_000, 114_000, 34_000]);
}
#[test]
fn draw_preserves_sticks_and_settles_tenpai() {
    let mut h = with_carried_sticks();
    h.players[0].waits = vec![3];
    h.exhausted();
    assert_eq!(h.bank.points, [52_000, 48_000, 49_000, 49_000]);
    assert_eq!(h.result.as_ref().unwrap()["carried"], 2000);
    assert_eq!(
        h.result.unwrap()["delta"],
        json!([3000, -1000, -1000, -1000])
    );
    assert_eq!(h.bank.dealer, 0);
    assert_eq!(h.bank.honba, 1);
    assert_eq!(h.bank.sticks, 2);
    let mut h = round();
    h.players[1].river.push(Drop {
        tile: 27,
        ..Default::default()
    });
    h.exhausted();
    assert_eq!(h.result.unwrap()["reason"], "流局满贯");
    assert_eq!(h.bank.points, [46_000, 58_000, 48_000, 48_000])
}
#[test]
fn abortive_draws_keep_the_dealer() {
    let mut h = round();
    for i in 1..4 {
        h.players[i].river.push(Drop {
            tile: 30,
            ..Default::default()
        })
    }
    offer(&mut h, 30);
    assert_eq!(h.result.unwrap()["reason"], "四风连打");
    assert_eq!(h.bank.honba, 1);
    assert_eq!(h.bank.dealer, 0);
    let mut h = round();
    for i in 1..4 {
        h.players[i].riichi = 1;
        h.bank.points[i] -= 1000;
        h.bank.sticks += 1;
    }
    h.offer(
        Offer {
            tile: 15,
            source: Source::River,
            declare: 1,
        },
        100,
    );
    let report = h.result.unwrap();
    assert_eq!(report["reason"], "四家立直");
    assert_eq!(report["carried"], 4000);
    assert_eq!(report["delta"], json!([-1000, -1000, -1000, -1000]));
    assert_eq!(h.bank.points, [49_000; 4]);
    let mut h = round();
    h.kans = 4;
    for i in 0..4 {
        h.players[i].melds.push(Meld {
            kind: Kind::Closed,
            tiles: vec![i as u8; 4],
            from: i,
            called: i as u8,
        })
    }
    offer(&mut h, 4);
    assert_eq!(h.result.unwrap()["reason"], "四杠散了");
}
#[test]
fn randomized_melds_conserve_every_physical_tile() {
    let mut rng = StdRng::seed_from_u64(188921);
    let mut ref_counts = [4; 37];
    for k in [4, 13, 22] {
        ref_counts[k] = 3
    }
    ref_counts[34..].fill(1);
    let mut kinds = [false; 3];
    for _ in 0..24 {
        let mut h = Hand::deal(Bank::new(1), 0, &mut rng);
        for _ in 0..256 {
            if h.result.is_some() {
                break;
            }
            let mut actual = [0; 37];
            for &t in h.live.iter().chain(&h.dead) {
                actual[t as usize] += 1
            }
            for p in &h.players {
                for &t in p.tiles.iter().chain(p.melds.iter().flat_map(|m| &m.tiles)) {
                    actual[t as usize] += 1
                }
                for r in p.river.iter().filter(|r| !r.taken) {
                    actual[r.tile as usize] += 1
                }
            }
            assert_eq!(actual, ref_counts);
            let i = (0..4).find(|&i| !h.options[i].is_empty()).unwrap();
            let actions = &h.options[i];
            let c = actions
                .iter()
                .position(|a| {
                    matches!(
                        a,
                        Ron | Tsumo
                            | Closed { .. }
                            | Added { .. }
                            | Kan { .. }
                            | Riichi { .. }
                            | Pon { .. }
                            | Chi { .. }
                    )
                })
                .unwrap_or_else(|| {
                    actions
                        .iter()
                        .enumerate()
                        .filter(|(_, a)| matches!(a, Discard { .. } | Pass))
                        .map(|(i, _)| i)
                        .collect::<Vec<_>>()
                        .choose(&mut rng)
                        .copied()
                        .unwrap()
                });
            match actions[c] {
                Chi { .. } => kinds[0] = true,
                Pon { .. } => kinds[1] = true,
                Kan { .. } | Added { .. } | Closed { .. } => kinds[2] = true,
                _ => (),
            }
            assert!(h.choose(i, h.step, c, 1));
        }
        assert!(h.result.is_some());
        assert_eq!(
            h.bank.points.iter().sum::<i32>() + h.bank.sticks * 1000,
            200_000
        )
    }
    assert_eq!(kinds, [true; 3]);
}

#[test]
fn previews_are_personal_and_obey_furiten_and_visibility() {
    let mut h = round();
    let i = 1;
    set(&mut h, i, &[0, 1, 2, 3, 4, 5, 10, 11, 12, 13, 13, 23, 24]);
    h.dead[4] = 22;
    h.players[0].river.push(Drop {
        tile: 22,
        taken: true,
        ..Default::default()
    });
    h.players[0].melds.push(Meld {
        kind: Kind::Chi,
        tiles: vec![20, 21, 22],
        from: 3,
        called: 22,
    });
    let v = h.view(i)["waitInfo"].clone();
    assert_eq!(v[0], json!([22, 2, 3]));
    h.players[2].tiles = vec![22, 22];
    h.dead[9] = 22;
    assert_eq!(h.view(i)["waitInfo"], v);
    assert!(h.gallery().get("waitInfo").is_none());
    h.players[i].river.push(Drop {
        tile: 25,
        ..Default::default()
    });
    assert_eq!(h.view(i)["waitInfo"][0][2], 7);
    h.players[i].river.clear();
    h.players[i].missed = true;
    assert_eq!(h.view(i)["waitInfo"][0][2], 11);
    h.players[i].riichi = 1;
    assert_eq!(h.view(i)["waitInfo"][0][2], 19);
}

#[test]
fn wait_without_yaku_and_preview_after_a_discard() {
    let mut h = round();
    h.players[1].melds.push(Meld {
        kind: Kind::Chi,
        tiles: vec![0, 1, 2],
        from: 0,
        called: 0,
    });
    set(&mut h, 1, &[12, 13, 14, 23, 24, 25, 2, 2, 3, 5]);
    let info = h.view(1)["waitInfo"].clone();
    assert_eq!(info[0][2], 0);
    h.turn = 1;
    h.draw = Some(4);
    h.players[1].tiles.push(4);
    h.turn_options(&[], 1);
    let view = h.view(1);
    let d = view["choices"]
        .as_array()
        .unwrap()
        .iter()
        .find(|a| a["kind"] == "discard" && a["tile"] == 4)
        .unwrap();
    assert_eq!(d["info"][0][2], 4);
}

#[test]
fn strategy_uses_private_and_exposed_information_only() {
    let mut h = round();
    h.turn = 1;
    set(&mut h, 1, &[0, 1, 2, 3, 4, 5, 10, 11, 12, 13, 13, 23, 24]);
    h.draw = Some(32);
    h.players[1].tiles.push(32);
    h.turn_options(&[], 0);
    let j = h.strategy(1, crate::room::Difficulty::Hard);
    assert!(matches!(h.options[1][j], Riichi { tile: 32 }));
    h.live.reverse();
    h.players[0].tiles = vec![22, 25];
    h.dead[9] = 32;
    assert_eq!(j, h.strategy(1, crate::room::Difficulty::Hard));
}
